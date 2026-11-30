const { HttpError } = require("./errors");

const ALLOWED = {
  DRAFT: ["PUBLISHED"],
  PUBLISHED: ["ARCHIVED"],
  ARCHIVED: ["PUBLISHED"], // restore
};

function assertTransition(from, to) {
  if (!(ALLOWED[from] || []).includes(to)) {
    throw new HttpError(409, `Cannot move a course from ${from} to ${to}`);
  }
}

module.exports = { assertTransition };