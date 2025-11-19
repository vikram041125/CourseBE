import { ddb } from "../libs/dynamo";
import {
  PutCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

import { CourseMeta } from "../models/courseModel";
import { Registration } from "../models/registrationModel";

import { pad, makeCourseId } from "../utils/helpers";
import {
  TABLE_NAME,
  SK_META,
  SK_REG_PREFIX,
  STATUS_REGISTERED,
  STATUS_CANCELLED,
  STATUS_CONFIRMED,
  STATUS_COURSE_CANCELLED,
  STATUS_COURSE_FULL,
} from "../constants/appConstants";

/**
 * Create a new course offering.
 *
 * PK = courseId
 * SK = "META"
 *
 * @param data - Course details including title, instructor, date, min/max employees
 * @returns courseId (string)
 * @throws Error if DynamoDB fails
 */

// CREATE COURSE
export async function createCourse(data: {
  courseTitle: string;
  instructor: string;
  date: string;
  minEmployees: number;
  maxEmployees: number;
}): Promise<string> {
  try {
    const { courseTitle, instructor, date ,minEmployees,maxEmployees} = data;

    // Check if date is in future
    const today = new Date();
    const courseDate = new Date(date);

    if (courseDate <= today) {
      throw new Error("Course date must not be from Past.");
    }
    if(minEmployees>maxEmployees){
      throw new Error("MinEmployee must not be greater than MaxEmployee")
    }
    // Generate unique courseId 
    const courseId = makeCourseId(courseTitle, instructor ,date);

    // Check if this course already exists
    const existingCourse = await ddb.send(
      new GetCommand({
        TableName: TABLE_NAME,
        Key: { PK: courseId, SK: SK_META },
      })
    );

    if (existingCourse.Item) {
      throw new Error("This course already exists for this instructor on this date.");
    }

    // Build item
    const item: CourseMeta = {
      PK: courseId,
      SK: SK_META,
      ...data,
      createdAt: new Date().toISOString(),
    };

    // Save to DB
    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: item,
      })
    );

    return courseId;

  } catch (err: any) {
    console.error("Create Course Error:", err.message);
    throw new Error(err.message || "Failed to create course.");
  }
}
/**
 * Get the META record of a course.
 *
 * @param courseId - ID of the course
 * @returns CourseMeta or undefined
 */
// GET COURSE
export async function getCourse(
  courseId: string
): Promise<CourseMeta | undefined> {
  const res = await ddb.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { PK: courseId, SK: SK_META },
    })
  );

  return res.Item as CourseMeta;
}
/**
 * Fetch all records (META + REG_xxxx) for a course.
 *
 * @param courseId - Course primary key
 * @returns Array of CourseMeta and Registration objects
 */
// GET ALL ITEMS
export async function getAllItems(
  courseId: string
): Promise<(CourseMeta | Registration)[]> {
  const res = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      KeyConditionExpression: "PK = :pk",
      ExpressionAttributeValues: { ":pk": courseId },
    })
  );

  return (res.Items as (CourseMeta | Registration)[]) || [];
}

/**
 * Register an employee for a course offering.
 *
 * Conditions enforced:
 * - Cannot register if course is full
 * - Only one registration per email (checked in controller)
 * - Registration numbers auto-increment: REG_0001, REG_0002…
 *
 * @param courseId - ID of the course
 * @param name - Employee name
 * @param email - Employee email
 * @returns registrationNumber (string) or COURSE_FULL_ERROR
 * @throws Error if course does not exist
 */
// REGISTER EMPLOYEE
export async function registerEmployee(
  courseId: string,
  name: string,
  email: string
): Promise<string> {
  try {
    // Fetch all items (course + registrations)
    const items = await getAllItems(courseId);

    // Find course metadata
    const course = items.find((i) => i.SK === SK_META);
    if (!course) throw new Error("Course not found");

    const courseMeta = course as CourseMeta;

    //Prevent late registration
    const today = new Date();
    const courseDate = new Date(courseMeta.date);

    if (today > courseDate) {
      throw new Error("REGISTRATION_CLOSED"); 
    }
    // Prevent duplicate registration by email
    const regs = items.filter((i) => i.SK.startsWith(SK_REG_PREFIX)) as Registration[];

    const isAlreadyRegistered = regs?.some((r) => r.email === email);
    if (isAlreadyRegistered) {
      throw new Error("ALREADY_REGISTERED");
    }

    // Course full
    if (regs.length >= courseMeta?.maxEmployees) {
      return STATUS_COURSE_FULL;
    }

    //generate next registration 
    const regNum = `${SK_REG_PREFIX}${pad(regs.length + 1)}`;

    // Registration item
    const newReg: Registration = {
      PK: courseId,
      SK: regNum,
      employeeName: name,
      email,
      status: STATUS_REGISTERED,
      createdAt: new Date().toISOString(),
    };

    // Save registration
    await ddb.send(
      new PutCommand({
        TableName: TABLE_NAME,
        Item: newReg,
      })
    );

    return regNum;
  } catch (err) {
    console.error("Register employee error:", err);
    throw err;
  }
}


/**
 * Cancel a registration.
 *
 * Rules enforced:
 * - Cannot cancel after course date
 * - Cannot cancel already cancelled registration
 * - Registration must exist
 *
 * @param courseId - Course ID
 * @param regNum - Registration number
 * @throws Error describing the reason for failure
 */
// CANCEL REGISTRATION
export async function cancelRegistration(courseId: string, regNum: string) {
  try {
    //Get all items (course + registrations)
    const items = await getAllItems(courseId);

    //Fetch course meta
    const course = items.find(i => i.SK === SK_META) as CourseMeta | undefined;
    if (!course) throw new Error("Course not found");

    //Prevent cancellation after course date
    const today = new Date().toISOString().split("T")[0] as string;
    if (course.date < today) {
      throw new Error("Cannot cancel after course date has passed");
    }

    //Find the registration record
    const reg = items.find(i => i.SK === regNum) as Registration | undefined;
    if (!reg) {
      throw new Error("Registration not found");
    }

    //Prevent cancelling already cancelled registrations
    if (reg.status === STATUS_CANCELLED) {
      throw new Error("Registration already cancelled");
    }

    // Update DynamoDB → mark as CANCELLED
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { PK: courseId, SK: regNum },
        UpdateExpression: "SET #s = :newStatus",
        ExpressionAttributeNames: { "#s": "status" },
        ExpressionAttributeValues: { ":newStatus": STATUS_CANCELLED },
      })
    );

  } catch (err) {
    console.error("Cancel Registration Error:", err);
    throw err; 
  }
}

/**
 * Allot course seats and return final sorted allotment list.
 *
 * Rules:
 * - Cannot allot after course date
 * - Must sort by registration number
 * - If minEmployees NOT met → course gets cancelled
 * - Still return list even if cancelled
 *
 * @param courseId - ID of the course
 * @returns Final allotment list or null if course doesn't exist
 * @throws Error for date violations
 */
// ALLOT COURSE
export async function allotCourse(courseId: string) {
  try {
    // Fetch all items for this course (META + REG_xxx)
    const items = await getAllItems(courseId);

    // Extract course metadata
    const course = items?.find((i) => i.SK === SK_META) as CourseMeta | undefined;
    if (!course) return null;

    // Check if allotment is attempted after course date
    const today = new Date().toISOString().split("T")[0] as string;
    if (course.date < today) {
      throw new Error("Cannot allot — course date has already passed");
    }

    // Fetch registrations only
    const regs = items.filter((i) =>
      i.SK.startsWith(SK_REG_PREFIX)
    ) as Registration[];

    // Filter active (non-cancelled) registrations
    const active = regs.filter((r) => r.status !== STATUS_CANCELLED);

    // Check whether course meets minimum employee requirement
    const meetsMin = active.length >= course.minEmployees;

    // Decide final status for all employees
    const finalStatus = meetsMin ? STATUS_CONFIRMED : STATUS_COURSE_CANCELLED;

    // Sort registrations numerically based on SK 
    const sortedRegs = [...regs].sort((a, b) => {
      const numA = parseInt(a.SK.replace(SK_REG_PREFIX, ""));
      const numB = parseInt(b.SK.replace(SK_REG_PREFIX, ""));
      return numA - numB;
    });

    // Final mapped response
    return sortedRegs.map((r) => ({
      registrationNumber: r.SK,
      employeeName: r.employeeName,
      email: r.email,
      courseOfferingId: courseId,
      courseName: course.courseTitle,
      instructor: course.instructor,
      date: course.date,
      finalStatus,
    }));

  } catch (err) {
    console.error("Allot Course Error:", err);
    throw err; 
  }
}