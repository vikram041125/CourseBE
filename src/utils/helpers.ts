import {
  REG_NUMBER_WIDTH,
  TITLE_CLEANUP_REGEX,
  COURSE_PREFIX
} from "../constants/appConstants";

export function pad(num: number, width: number = REG_NUMBER_WIDTH): string {
  const str = String(num);
  return str.length >= width ? str : "0".repeat(width - str.length) + str;
}

export function makeCourseId(title: string,instructor:string, date: string): string {
  const cleanTitle = title.trim().replace(TITLE_CLEANUP_REGEX, "-").toUpperCase();
  const cleanInstructor=instructor.trim().replace(TITLE_CLEANUP_REGEX,"-").toUpperCase();
  return `${COURSE_PREFIX}${cleanTitle}_${cleanInstructor}_${date}`;
}
