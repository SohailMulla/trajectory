const { SAMPLE_INTAKE } = require("../lib/sample");

module.exports = async function handler(req, res) {
  res.status(200).json(SAMPLE_INTAKE);
};
