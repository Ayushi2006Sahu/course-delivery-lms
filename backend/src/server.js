require("dotenv/config");
const express = require("express");
const cors = require("cors");

const app = express();
const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(",").map((s) => s.trim())
  : true; // no FRONTEND_URL set (local development): allow any origin
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/auth", require("./routes/auth"));
app.use("/api/courses", require("./routes/courses"));
app.use("/api/courses/:courseId/lessons", require("./routes/lessons"));
app.use("/api", require("./routes/enrollments"));
app.use("/api", require("./routes/bulk"));
app.use("/api", require("./routes/activity"));
app.use("/api", require("./routes/alerts"));
app.use("/api", require("./routes/dashboard"));

// Central error handler (Express 5 forwards async errors here)
app.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: "Something went wrong" });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API running on http://localhost:${port}`));