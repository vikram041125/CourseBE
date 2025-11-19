import { Request, Response } from "express";
import {
  AddCourseSchema,
  RegisterSchema,
  CancelSchema,
} from "../validators/courseValidation";

import {
  createCourse,
  getCourse,
  registerEmployee,
  cancelRegistration,
  allotCourse,
} from "../services/courseService";

import {
  STATUS_COURSE_FULL,
  STATUS_CANCELLED,
  STATUS_CONFIRMED,
} from "../constants/appConstants";

//Add course controller
export async function addCourse(req: Request, res: Response) {
  const { error } = AddCourseSchema.validate(req.body);

  // Joi validation errors
  if (error) {
    return res.status(400).json({
      error: error.details.map((d) => d.message),
    });
  }

  try {
    const courseId = await createCourse(req.body);

    return res.status(200).json({
      message: "Course Added",
      courseOfferingId: courseId,
    });

  } catch (err: any) {

    console.error("Add course error:", err);

    if (err instanceof Error) {
      return res.status(400).json({
        error: err.message
      });
    }

    return res.status(500).json({
      error: "Internal server error"
    });
  }
}

export async function register(req: Request, res: Response) {
  //Validate input body
  const { error } = RegisterSchema.validate(req.body);
  if (error) return res.status(400).json({ error: error.details });

  try {
    const { employeeName, email, courseOfferingId } = req.body;

    // Get course meta
    const course = await getCourse(courseOfferingId);
    if (!course) return res.status(404).json({ error: "Course not found" });

    //Prevent registration if course date is in the past
    const today = new Date().toISOString().split("T")[0] as string;

    if (!course.date) {
      return res.status(400).json({ error: "Course date is missing" });
    }
    if (course.date < today) {
      return res.status(400).json({
        error: "Cannot register for a course that has already happened",
      });
    }

    // Prevent duplicate registration by email
    const allItems = await allotCourse(courseOfferingId); // gives all registrations
    const alreadyRegistered = allItems?.find((r) => r.email === email);

    if (alreadyRegistered) {
      return res.status(400).json({
        error: "Employee already registered for this course",
      });
    }

    //Perform registration
    const regNo = await registerEmployee(courseOfferingId, employeeName, email);

    //If service returns COURSE_FULL, send proper message
    if (regNo === STATUS_COURSE_FULL) {
      return res.json({ result: STATUS_COURSE_FULL });
    }

    //Success response
    return res.json({
      result: "ACCEPTED",
      registrationNumber: regNo,
    });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ error: "Internal Server Error" });
  }
}

//Cancel controller
export async function cancel(req: Request, res: Response) {
  // Validate input using Joi
  const { error } = CancelSchema.validate(req.body);
  if (error) {
    return res.status(400).json({ error: error.details });
  }

  const { courseOfferingId, registrationNumber } = req.body;

  try {
    // Call service function
    await cancelRegistration(courseOfferingId, registrationNumber);

    // Cancellation successful
    return res.json({ status: STATUS_CANCELLED });

  } catch (err: any) {
    console.error("Cancel error:", err);

    // Specific known errors from service
    if (err.message === "Course not found") {
      return res.status(404).json({ error: "Course not found" });
    }

    if (err.message === "Registration not found") {
      return res.status(404).json({ error: "Registration not found" });
    }

    if (err.message === "Registration already cancelled") {
      return res.status(400).json({ error: "Registration already cancelled" });
    }

    if (err.message === "Cannot cancel after course date has passed") {
      return res.status(400).json({
        error: "Cannot cancel after course date has passed"
      });
    }

    // Unexpected error
    return res.status(500).json({ error: "Internal Server Error" });
  }
}
//course allot
export async function allot(req: Request, res: Response) {
  const { courseOfferingId } = req.params;

  // Validation
  if (!courseOfferingId) {
    return res.status(400).json({ error: "courseOfferingId is required" });
  }

  try {
    const list = await allotCourse(courseOfferingId);

    // If no course found
    if (!list) {
      return res.status(404).json({ error: "Course not found" });
    }

    return res.json({
      message: "ALLOTMENT_DONE",
      list,
    });

  } catch (err: any) {
    console.error("Allot error:", err);

    // Catch course-date related errors
    if (
      err instanceof Error &&
      err.message.includes("course date has already passed")
    ) {
      return res.status(400).json({
        error: "Cannot allot — course date has already passed",
      });
    }

    return res.status(500).json({ error: "Internal Server Error" });
  }
}