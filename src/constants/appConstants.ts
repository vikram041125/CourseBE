export const TABLE_NAME = process.env.DDB_TABLE || "COURSE_APP";


export const SK_META = "META";               
export const SK_REG_PREFIX = "REG_";          


export const STATUS_REGISTERED = "REGISTERED";
export const STATUS_CANCELLED = "CANCELLED";
export const STATUS_CONFIRMED = "CONFIRMED";
export const STATUS_COURSE_CANCELLED = "COURSE_CANCELED";
export const STATUS_COURSE_FULL = "COURSE_FULL_ERROR";


export const REG_NUMBER_WIDTH = 4;            
export const TITLE_CLEANUP_REGEX = /\s+/g;    
export const COURSE_PREFIX = "COURSE_";       
