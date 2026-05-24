/**
 * Student Registration Portal — Backend Server (MongoDB)
 * Run with: node server.js
 * API runs on: http://localhost:3000
 */

const express   = require('express');
const cors      = require('cors');
const multer    = require('multer');
const path      = require('path');
const fs        = require('fs');
const mongoose  = require('mongoose');
const { body, validationResult } = require('express-validator');

const app  = express();
const PORT = 3000;

// ── Connect to MongoDB ────────────────────────────────────────
mongoose.connect('mongodb://localhost:27017/student_portal')
  .then(() => console.log('✅ MongoDB connected — database: student_portal'))
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err.message);
    console.error('   Make sure MongoDB is running: net start MongoDB');
    process.exit(1);
  });

// ── Student Schema ────────────────────────────────────────────
const studentSchema = new mongoose.Schema({
  fullname:     { type: String, required: true, trim: true },
  gender:       { type: String, enum: ['male', 'female'], required: true },
  age:          { type: Number, required: true, min: 15, max: 60 },
  region:       { type: String, required: true },
  father:       { type: String, default: '' },
  mother:       { type: String, default: '' },
  course:       { type: String, required: true },
  year:         { type: Number, required: true },
  email:        { type: String, required: true, unique: true, lowercase: true },
  phone:        { type: String, default: '' },
  photo:        { type: String, default: null },
  registeredAt: { type: Date, default: Date.now }
});

const Student = mongoose.model('Student', studentSchema);

// ── Middleware ────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

// ── Photo Upload (Multer) ─────────────────────────────────────
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename:    (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `photo_${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/jpeg|jpg|png|webp/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPG/PNG images are allowed'));
  }
});

// ── Validation Rules ──────────────────────────────────────────
const registrationRules = [
  body('fullname').trim().notEmpty().isLength({ min: 3 }),
  body('gender').isIn(['male', 'female']),
  body('age').isInt({ min: 15, max: 60 }),
  body('region').notEmpty(),
  body('course').notEmpty(),
  body('year').isInt({ min: 2020, max: 2030 }),
  body('email').isEmail().normalizeEmail(),
];

// ════════════════════════════════════════════════════════════
//  ROUTES
// ════════════════════════════════════════════════════════════

// ── POST /api/register ────────────────────────────────────────
app.post('/api/register', upload.single('photo'), registrationRules, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array().map(e => ({ field: e.path, msg: e.msg }))
    });
  }

  try {
    const student = new Student({
      fullname: req.body.fullname,
      gender:   req.body.gender,
      age:      parseInt(req.body.age),
      region:   req.body.region,
      father:   req.body.father   || '',
      mother:   req.body.mother   || '',
      course:   req.body.course,
      year:     parseInt(req.body.year),
      email:    req.body.email,
      phone:    req.body.phone    || '',
      photo:    req.file ? `/uploads/${req.file.filename}` : null,
    });

    await student.save();
    console.log(`✅ Saved: [${student._id}] ${student.fullname}`);

    res.status(201).json({
      success:   true,
      message:   'Registration successful!',
      studentId: student._id,
      student
    });

  } catch (err) {
    // Duplicate email
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'This email is already registered.',
        errors:  [{ field: 'email', msg: 'Email already exists' }]
      });
    }
    console.error('Save error:', err.message);
    res.status(500).json({ success: false, message: 'Server error. Try again.' });
  }
});

// ── GET /api/students ─────────────────────────────────────────
app.get('/api/students', async (req, res) => {
  try {
    const students = await Student.find().sort({ registeredAt: -1 });
    res.json({ success: true, count: students.length, students });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/students/:id ─────────────────────────────────────
app.get('/api/students/:id', async (req, res) => {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, student });
  } catch (err) {
    res.status(400).json({ success: false, message: 'Invalid ID format' });
  }
});

// ── DELETE /api/students/:id ──────────────────────────────────
app.delete('/api/students/:id', async (req, res) => {
  try {
    const student = await Student.findByIdAndDelete(req.params.id);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    res.json({ success: true, message: `${student.fullname} removed from database` });
  } catch (err) {
    res.status(400).json({ success: false, message: 'Invalid ID format' });
  }
});

// ── Multer error handler ──────────────────────────────────────
app.use((err, req, res, next) => {
  if (err) return res.status(400).json({ success: false, message: err.message });
  next();
});

// ── Start ─────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Server running at http://localhost:${PORT}`);
  console.log(`📋 Endpoints:`);
  console.log(`   POST   /api/register       → Register new student`);
  console.log(`   GET    /api/students        → List all students`);
  console.log(`   GET    /api/students/:id    → Get one student`);
  console.log(`   DELETE /api/students/:id    → Remove student\n`);
});