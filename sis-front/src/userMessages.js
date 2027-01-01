/** End-user copy only — never surface API or technical details in the UI. */

export const MSG = {
  AUTH_MISSING_FIELDS: 'Please enter your username and password.',
  AUTH_SIGN_IN_FAILED:
    "We couldn't sign you in. Check your username and password and try again.",
  AUTH_UNAVAILABLE: "Sign-in isn't available right now. Please try again later.",
  AUTH_LMS_DOWN: "The LMS is not answering right now, so we couldn't sign you in. Try again in a few minutes.",
  AUTH_TOO_MANY: 'Too many sign-in attempts. Wait a minute, then try again.',
  AUTH_NO_CONNECTION: 'The SIS could not be reached. Check your internet connection and try again.',
  AUTH_UNEXPECTED: 'Something went wrong. Please try again.',

  PERMISSION_DENIED: "You don't have permission to do that.",

  GENERIC_RETRY: 'Something went wrong. Please try again.',

  LOAD_CATEGORIES: "We couldn't load grade levels right now. Please try again.",
  LOAD_COURSES_GRADE: "We couldn't load courses for this grade level. Please try again.",
  LOAD_COURSES_CATEGORY: "We couldn't load courses for this category. Please try again.",
  LOAD_COURSE_STUDENTS: "We couldn't load students for this course. Please try again.",
  LOAD_DETAILED_GRADES: "We couldn't load detailed grades. Please try again.",
  LOAD_GRADE_OVERVIEW: "We couldn't load your grade overview right now. Please try again.",
  LOAD_MY_GRADES_PARTIAL:
    "We couldn't load your grades right now. You can still browse categories.",

  FETCH_GRADES_FAILED: "We couldn't load these grades. Please try again.",
  GRADES_INCOMPLETE:
    'Some grades could not be read from the LMS. Try again in a minute. If they are still missing, the SIS may not be allowed to see them.',

  EMPTY_NO_STUDENTS_COURSE: 'No enrolled students found for this course.',

  VALIDATION_PICK_GRADE: 'Pick a grade level first.',
  VALIDATION_SELECT_COURSE: 'Select a course to see enrolled students.',

  STUDENT_ACCOUNT_FALLBACK: 'Student account',
};

export function messageForHttpStatus(status) {
  if (status === 401) return MSG.GENERIC_RETRY;
  if (status === 403) return MSG.PERMISSION_DENIED;
  return MSG.GENERIC_RETRY;
}

export function loginMessageForStatus(status) {
  if (status === 429) return MSG.AUTH_TOO_MANY;
  if (status === 503) return MSG.AUTH_LMS_DOWN;
  if (status >= 500) return MSG.AUTH_UNAVAILABLE;
  return MSG.AUTH_SIGN_IN_FAILED;
}
