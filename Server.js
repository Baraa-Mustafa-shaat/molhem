const bodyParser = require('body-parser');
const cors = require('cors');
const { exec } = require('child_process'); 
const { Pool } = require('pg');
const path = require('path');
const fs = require('fs');
const os = require('os');
const port = 3000;
const url = `http://localhost:${port}/Mulhem_Education_Center/login`;
const { MessageMedia } = require('whatsapp-web.js');
const mysql = require('mysql2');
const express = require('express');
const app = express();
const session = require('express-session')

// =================== 1. إعدادات قاعدة البيانات ===================
const pool = new Pool({
  user: 'braa',
  host: 'localhost',
  database: 'Hamada_Db',
  password: '123456',
  port: 5432,
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

app.use(session({
    secret: 'molham_secret_key_123', // غير هذا المفتاح لأي نص عشوائي
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false } // اجعلها false إذا كنت تستخدم http وليس https
}));




// =================== 2. إعدادات السيرفر (Middlewares) ===================
app.use(cors());
// رفعنا الحد المسموح به إلى 50 ميجا عشان صور الوصلات
app.use(bodyParser.json({ limit: '50mb' })); 

// 🔥 السطر السحري: تقديم الملفات من مجلد public 🔥
app.use(express.static(path.join(__dirname, 'public')));

// 1. وسيط (Middleware) للتأكد من تسجيل الدخول
const protect = (req, res, next) => {
    if (req.session.user) {
        next(); // مسجل دخول؟ تفضل مر
    } else {
        res.redirect('/login'); // مش مسجل؟ ارجع للوجين
    }
};

// 2. الروابط الجديدة "المقنّعة"
// 1. مسار تسجيل الدخول (مفتوح للجميع)
app.get('/Mulhem_Education_Center/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'html', 'login.html'));
});

// 2. المسارات المحمية (للأدمن والمحاسب)
app.get('/Mulhem_Education_Center/main', protect, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'html', 'Dashboard.html'));
});

app.get('/Mulhem_Education_Center/students', protect, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'html', 'Student.html'));
});

app.get('/Mulhem_Education_Center/money-records', protect, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'html', 'Finance.html'));
});

// 3. مسارات خاصة بالأدمن فقط (حماية إضافية على مستوى السيرفر)
app.get('/Mulhem_Education_Center/teachers', protect, (req, res) => {
    if (req.session.user.role === 'admin') {
        res.sendFile(path.join(__dirname, 'public', 'html', 'Teachers.html'));
    } else {
        res.redirect('/Mulhem_Education_Center/main?error=unauthorized');
    }
});

app.get('/Mulhem_Education_Center/courses', protect, (req, res) => {
    if (req.session.user.role === 'admin') {
        res.sendFile(path.join(__dirname, 'public', 'html', 'Courses.html'));
    } else {
        res.redirect('/Mulhem_Education_Center/main?error=unauthorized');
    }
});

app.get('/Mulhem_Education_Center/advanced-settings', protect, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'html', 'settings.html'));
});

// 4. مسار تسجيل الخروج (Logout)
app.get('/Mulhem_Education_Center/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/Mulhem_Education_Center/login');
});



// =================== 3. دوال مساعدة (Helpers) ===================

// دالة لتوليد كود الطالب (STU-0001) أو المدرس
async function generateCode(prefix) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        
        // نزيد العداد أو ننشئه لو مش موجود
        const result = await client.query(`
            INSERT INTO my_schema.code_counters_tb (cnt_prefix, cnt_year_month, cnt_counter)
            VALUES ($1, '0000', 1)
            ON CONFLICT (cnt_prefix)
            DO UPDATE SET cnt_counter = my_schema.code_counters_tb.cnt_counter + 1
            RETURNING cnt_counter;
        `, [prefix]);

        const counter = result.rows[0].cnt_counter;
        // تنسيق الرقم ليصبح 4 خانات (0001)
        const codeNumber = String(counter).padStart(4, '0');
        
        await client.query('COMMIT');
        return `${prefix}-${codeNumber}`;
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally {
        client.release();
    }
}

// =================== 4. APIs تسجيل الدخول ===================
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        // 1. استعلام قاعدة البيانات
        const result = await pool.query(
            `SELECT usr_id, usr_username, usr_role FROM my_schema.users_tb 
             WHERE usr_username=$1 AND usr_password_hash=$2 AND usr_is_active=TRUE`,
            [username, password]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ message: 'بيانات الدخول غير صحيحة أو الحساب معطل' });
        }

        const user = result.rows[0];

        // 2. تخزين البيانات في الجلسة (req.session)
        // ملاحظة: تأكد أنك أضفت app.use(session(...)) قبل هذا المسار
        req.session.user = {
            id: user.usr_id,
            username: user.usr_username,
            role: user.usr_role
        };

        // 3. التحقق من الأدوار وتحديد المسار الصحيح
        if (user.usr_role === 'admin' || user.usr_role === 'reception') {
            return res.json({ 
                // أضفت /html/ لأنك ذكرت أن ملفاتك داخل مجلد html داخل public
                redirect: '/html/Dashboard.html', 
                message: `أهلاً بك ${user.usr_username}`,
                user: {
                    usr_id: user.usr_id,
                    usr_name: user.usr_username,
                    usr_role: user.usr_role // ضروري جداً لإخفاء عناصر الواجهة
                }
            });
        } else {
            return res.status(403).json({ message: 'عذراً، لم يتم تفعيل لوحة التحكم لهذا الدور بعد' });
        }

    } catch (err) {
        console.error("Login Error:", err);
        res.status(500).json({ message: 'خطأ داخلي في السيرفر' });
    }
});

// =================== 5. APIs الداشبورد ===================
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        // 1. تحديد اليوم الحالي باللغة العربية ليطابق المسجل في الجداول
        const dayResult = await pool.query(`
            SELECT CASE EXTRACT(DOW FROM CURRENT_DATE)
                WHEN 0 THEN 'الأحد'
                WHEN 1 THEN 'الإثنين'
                WHEN 2 THEN 'الثلاثاء'
                WHEN 3 THEN 'الأربعاء'
                WHEN 4 THEN 'الخميس'
                WHEN 5 THEN 'الجمعة'
                WHEN 6 THEN 'السبت'
            END AS today_arabic
        `);
        const todayArabic = dayResult.rows[0].today_arabic;

        /* ========= 2. تفاصيل حصص اليوم (المساقات النشطة اليوم) ========= */
        const todayClassesQuery = await pool.query(`
            SELECT 
                c.crs_title AS course_name,
                (t.tch_first_name || ' ' || t.tch_family_name) AS teacher_name,
                r.rom_name AS room_name,
                sch.sch_start_time,
                sch.sch_end_time,
                o.ofr_id
            FROM my_schema.offering_schedules_tb sch
            JOIN my_schema.offerings_tb o ON sch.ofr_id = o.ofr_id
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON o.rom_id = r.rom_id
            WHERE o.ofr_status = 'active'
              AND TRIM(sch.sch_day_of_week) = $1
            ORDER BY sch.sch_start_time ASC
        `, [todayArabic]);

        /* ========= 3. تفاصيل طلاب اليوم (المتواجدين بالقاعات اليوم) ========= */
        const todayStudentsQuery = await pool.query(`
            SELECT * FROM (
                SELECT DISTINCT ON (s.std_id)
                    (s.std_first_name || ' ' || s.std_family_name) AS student_name,
                    s.std_phone_primary AS phone,
                    c.crs_title AS course_name,
                    r.rom_name AS room_name,
                    sch.sch_start_time,
                    s.std_id -- مطلوب للـ DISTINCT ON
                FROM my_schema.enrollments_tb e
                JOIN my_schema.students_tb s ON e.std_id = s.std_id
                JOIN my_schema.offerings_tb o ON e.ofr_id = o.ofr_id
                JOIN my_schema.offering_schedules_tb sch ON o.ofr_id = sch.ofr_id
                JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
                JOIN my_schema.rooms_tb r ON o.rom_id = r.rom_id
                WHERE e.enr_status = 'active'
                  AND o.ofr_status = 'active'
                  AND TRIM(sch.sch_day_of_week) = $1
                ORDER BY s.std_id, sch.sch_start_time ASC
            ) AS subquery
            ORDER BY sch_start_time ASC
        `, [todayArabic]);

        /* ========= 4. المدرسين المتاحين اليوم ========= */
        const teachersTodayQuery = await pool.query(`
            SELECT DISTINCT
                (t.tch_first_name || ' ' || t.tch_family_name) AS teacher_name,
                t.tch_phone_primary,
                a.avl_start_time,
                a.avl_end_time
            FROM my_schema.teachers_tb t
            JOIN my_schema.teacher_availability_tb a ON t.tch_id = a.tch_id
            WHERE t.is_deleted = FALSE
              AND TRIM(a.avl_day_of_week) = $1
        `, [todayArabic]);

        /* ========= 5. إحصائيات المالية (صافي اليوم) ========= */
        const incomeQuery = await pool.query(`
            SELECT COALESCE(SUM(pay_amount), 0) AS total_income
            FROM my_schema.payments_tb
            WHERE pay_date::date = CURRENT_DATE
        `);

        const expensesQuery = await pool.query(`
            SELECT COALESCE(SUM(exp_amount), 0) AS total_expenses
            FROM my_schema.expenses_tb
            WHERE exp_date::date = CURRENT_DATE
        `);

        const totalIncome = Number(incomeQuery.rows[0].total_income);
        const totalExpenses = Number(expensesQuery.rows[0].total_expenses);
        const netIncome = totalIncome - totalExpenses;

        /* ========= 6. الفواتير المستحقة (خلال أسبوع) ========= */
        const unpaidInvoicesQuery = await pool.query(`
            SELECT 
                (s.std_first_name || ' ' || s.std_family_name) AS student_name,
                s.std_phone_primary,
                c.crs_title,
                i.inv_due_date,
                i.inv_total_amount,
                (i.inv_total_amount - COALESCE((SELECT SUM(p.pay_amount) FROM my_schema.payments_tb p WHERE p.inv_id = i.inv_id), 0)) AS remaining_balance
            FROM my_schema.invoices_tb i
            JOIN my_schema.enrollments_tb e ON i.enr_id = e.enr_id
            JOIN my_schema.students_tb s ON e.std_id = s.std_id
            JOIN my_schema.offerings_tb o ON e.ofr_id = o.ofr_id
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            WHERE i.inv_status IN ('pending', 'partially_paid', 'overdue')
              AND i.inv_due_date <= CURRENT_DATE + INTERVAL '7 days'
            ORDER BY i.inv_due_date ASC
            LIMIT 10
        `);

        const todayDate = new Date();
        todayDate.setHours(0, 0, 0, 0);

        const unpaidInvoices = unpaidInvoicesQuery.rows.map(row => {
            const dueDate = new Date(row.inv_due_date);
            const diffDays = Math.floor((dueDate - todayDate) / (1000 * 60 * 60 * 24));
            return { ...row, daysRemaining: diffDays };
        });

        /* ========= 7. الإرسال النهائي بالأسماء المتوافقة مع الفرونت إند ========= */
        res.json({
            // الحقول المطلوبة للكروت مباشرة
            studentsCount: todayStudentsQuery.rowCount,   // عدد طلاب اليوم
            teachersCount: teachersTodayQuery.rowCount,   // عدد المدرسين المتاحين اليوم
            activeOfferings: todayClassesQuery.rowCount,  // عدد حصص اليوم
            todayIncome: netIncome,                       // صافي دخل اليوم (يمنع الـ NaN)

            // البيانات التفصيلية للجداول والمودالز
            details: {
                todayClasses: todayClassesQuery.rows,
                todayStudents: todayStudentsQuery.rows,
                todayTeachers: teachersTodayQuery.rows
            },
            unpaidInvoices: unpaidInvoices
        });

    } catch (err) {
        console.error('Dashboard API Error:', err.message);
        res.status(500).json({
            message: 'خطأ في جلب إحصائيات اليوم',
            error: err.message
        });
    }
});

// =================== 6. APIs الدفع (Payment) ===================
app.post('/api/pay', async (req, res) => {
    const dbClient = await pool.connect(); // غيّرنا الاسم لـ dbClient عشان ما يتداخل مع whatsapp client
    try {
        const { 
            inv_id, amount, method, notes, collected_by, 
            receiptImageBase64, studentName, receiptId, 
            bankAccountName, nextDueDate 
        } = req.body;

        await dbClient.query('BEGIN');

        // [جديد] جلب رقم واتساب الطالب بناءً على رقم الفاتورة
        const studentQuery = await dbClient.query(`
            SELECT s.std_whatsapp_with_prefix 
            FROM my_schema.students_tb s
            JOIN my_schema.enrollments_tb e ON s.std_id = e.std_id
            JOIN my_schema.invoices_tb i ON e.enr_id = i.enr_id
            WHERE i.inv_id = $1
        `, [inv_id]);

        const studentPhone = studentQuery.rows[0]?.std_whatsapp_with_prefix;

        // --- (نفس كود الإدخال والتحديث القديم) ---
        const reference = method === 'bank_transfer' ? bankAccountName : null;
        await dbClient.query(`
            INSERT INTO my_schema.payments_tb (inv_id, pay_receipt_code, pay_amount, pay_method, usr_id_collected_by, pay_notes, pay_reference)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [inv_id, receiptId, amount, method, collected_by, notes, reference]);

        const paidRes = await dbClient.query(`SELECT SUM(pay_amount) as total FROM my_schema.payments_tb WHERE inv_id = $1`, [inv_id]);
        const invRes = await dbClient.query(`SELECT inv_total_amount FROM my_schema.invoices_tb WHERE inv_id = $1`, [inv_id]);
        const paid = Number(paidRes.rows[0].total);
        const total = Number(invRes.rows[0].inv_total_amount);
        
        let status = paid >= total ? 'paid' : (paid > 0 ? 'partially_paid' : 'pending');
        
        await dbClient.query(`
            UPDATE my_schema.invoices_tb SET inv_status = $1, inv_due_date = $2 WHERE inv_id = $3
        `, [status, nextDueDate, inv_id]);

        // --- [تعديل] حفظ الصورة وإرسالها واتساب ---
        if (receiptImageBase64 && studentPhone) {
            const desktopDir = path.join(os.homedir(), 'Desktop', 'دفعات المركز');
            const safeName = studentName.trim().replace(/[\\/:*?"<>|]/g, '_');
            const studentDir = path.join(desktopDir, safeName);
            if (!fs.existsSync(studentDir)) fs.mkdirSync(studentDir, { recursive: true });

            const now = new Date();
            const fileName = `${now.getTime()}.jpg`;
            const filePath = path.join(studentDir, fileName);
            const base64Data = receiptImageBase64.replace(/^data:image\/jpeg;base64,/, "");

            // 1. حفظ الملف على الجهاز
            fs.writeFileSync(filePath, base64Data, 'base64');

            // 2. إرسال الصورة عبر الواتساب (تلقائياً)
            try {
                const cleanPhone = studentPhone.toString().replace(/^00|^[+]/, "");
                const chatId = `${cleanPhone}@c.us`;
                
                // تحويل الـ base64 إلى Media Object
                const media = new MessageMedia('image/jpeg', base64Data, fileName);
                
                const captionText = `*سند قبض إلكتروني* 🧾\n\n` +
                                    `عزيزي الطالب: *${studentName}*\n` +
                                    `تم استلام مبلغ: *${amount} شيكل*\n` +
                                    `رقم السند: ${receiptId}\n` +
                                    `حالة الفاتورة: ${status === 'paid' ? 'مدفوعة بالكامل ✅' : 'مدفوعة جزئياً ⏳'}\n` +
                                    `موعد الدفعة القادمة: ${nextDueDate || 'غير محدد'}\n\n` +
                                    `شكراً لثقتكم بمركزنا.`;

                await client.sendMessage(chatId, media, { caption: captionText });
                console.log(`[WHATSAPP] Receipt sent to ${studentName}`);
            } catch (wsErr) {
                console.error('[WHATSAPP ERROR] Failed to send receipt:', wsErr.message);
            }
        }

        await dbClient.query('COMMIT');
        res.json({ success: true, message: 'تم حفظ الدفعة وإرسال الوصل للطالب بنجاح 🚀' });
        
    } catch (err) {
        await dbClient.query('ROLLBACK');
        console.error('خطأ في عملية الدفع:', err);
        res.status(500).json({ success: false, message: 'فشلت عملية الدفع' });
    } finally {
        dbClient.release();
    }
});

// =================== 7. APIs إدارة الطلاب (Students) ===================
// أ. جلب الطلاب (بحث + فلاتر متقدمة)
app.get('/api/students', async (req, res) => {
    // نستقبل الفلاتر الجديدة
    const { search, gender, stage, grade, branch } = req.query;

    let query = `
        SELECT 
            std_id, std_code, 
            std_first_name, std_middle_name, std_last_name, std_family_name,
            std_gender, std_stage, std_grade, std_branch_track, std_age,
            std_phone_primary, std_parent_phone, std_created_at
        FROM my_schema.students_tb
    `;
    
    const values = [];
    const conditions = [];
    let paramIndex = 1;

    // 1. البحث النصي (الاسم، الكود، الهاتف)
    if (search) {
        const searchTerm = `%${search.toLowerCase()}%`;
        conditions.push(`
            (LOWER(std_first_name) LIKE $${paramIndex} OR
             LOWER(std_middle_name) LIKE $${paramIndex} OR
             LOWER(std_last_name) LIKE $${paramIndex} OR
             LOWER(std_family_name) LIKE $${paramIndex} OR
             LOWER(std_code) LIKE $${paramIndex} OR
             std_phone_primary LIKE $${paramIndex})
        `);
        values.push(searchTerm);
        paramIndex++;
    }

    // 2. فلتر الجنس (M/F)
    if (gender) {
        conditions.push(`std_gender = $${paramIndex}`);
        values.push(gender);
        paramIndex++;
    }

    // 3. فلتر المرحلة (ابتدائي/إعدادي...)
    if (stage) {
        conditions.push(`std_stage = $${paramIndex}`);
        values.push(stage);
        paramIndex++;
    }

    // 4. فلتر الصف (1-12)
    if (grade) {
        conditions.push(`std_grade = $${paramIndex}`);
        values.push(grade);
        paramIndex++;
    }

    // 5. فلتر الفرع (علمي/أدبي...)
    if (branch) {
        conditions.push(`std_branch_track = $${paramIndex}`);
        values.push(branch);
        paramIndex++;
    }

    // تجميع الشروط
    if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY std_created_at DESC;';

    try {
        const result = await pool.query(query, values);
        res.status(200).json(result.rows);
    } catch (error) {
        console.error('Error fetching students:', error);
        res.status(500).json({ message: 'فشل جلب البيانات' });
    }
});


// ب. جلب طالب واحد (للتعديل)
app.get('/api/students/:stdId', async (req, res) => {
    const { stdId } = req.params;
    try {
        const result = await pool.query(`SELECT * FROM my_schema.students_tb WHERE std_id = $1`, [stdId]);
        if (result.rows.length === 0) return res.status(404).json({ message: 'الطالب غير موجود' });
        res.status(200).json(result.rows[0]);
    } catch (error) {
        res.status(500).json({ message: 'خطأ في السيرفر' });
    }
});


// ج. إضافة طالب جديد (الكود المصحح والمتوافق)
app.post('/api/students/add', async (req, res) => {
    const client = await pool.connect();
    try {
        const { 
            std_first_name, std_middle_name, std_last_name, std_family_name, 
            std_gender, std_stage, std_grade, std_branch_track, std_age,
            std_phone_primary, std_parent_phone, std_whatsapp_with_prefix,
            std_address, std_notes,
            selected_offerings 
        } = req.body;

        await client.query('BEGIN');

        // 1. توليد كود الطالب
        const stdCode = 'STD-' + Math.floor(10000 + Math.random() * 90000);

        // 2. إدخال الطالب في جدول الطلاب
        const insertStdQuery = `
            INSERT INTO my_schema.students_tb 
            (std_code, std_first_name, std_middle_name, std_last_name, std_family_name, 
             std_gender, std_stage, std_grade, std_branch_track, std_age,
             std_phone_primary, std_parent_phone, std_whatsapp_with_prefix, 
             std_address, std_notes)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            RETURNING std_id;
        `;
        
        const stdRes = await client.query(insertStdQuery, [
            stdCode, std_first_name, std_middle_name, std_last_name, std_family_name,
            std_gender, std_stage, std_grade || null, std_branch_track || null, std_age || null,
            std_phone_primary, std_parent_phone, std_whatsapp_with_prefix,
            std_address || null, std_notes || null
        ]);
        const newStdId = stdRes.rows[0].std_id;

        // 3. معالجة الدورات المسجلة
        if (selected_offerings && selected_offerings.length > 0) {
            for (const item of selected_offerings) {
                let finalOfrId;
                let finalPrice = 0;

                // أ- تحديد الجنس المستهدف للشعبة
                let targetGender = 'Mix';
                const gNum = parseInt(std_grade);
                if (std_grade !== 'external' && !isNaN(gNum) && gNum >= 3) {
                    targetGender = std_gender; 
                }

                // ب- معالجة "التسجيل المبدئي" (المواد الجديدة)
                if (typeof item === 'string' && item.startsWith('NEW|')) {
                    const parts = item.split('|');
                    const rawSubject = parts[1]; 
                    const price = parseFloat(parts[2]);

                    // --- منطق التأسيس الذكي ---
                    const isFoundation = rawSubject.includes('تأسيس') || rawSubject.includes('تاسيس');
                    let dbTitle = rawSubject;
                    let targetGrades = std_grade || 'all';

                    if (isFoundation) {
                        // إذا كانت تأسيس: لا نعدل العنوان، ونفتحها لكل الصفوف 1-9
                        targetGrades = '1,2,3,4,5,6,7,8,9';
                    } else {
                        // إذا كانت مادة عادية: نخصص العنوان حسب صف الطالب وفرعه
                        if (std_grade && !rawSubject.includes('صف')) {
                            dbTitle += ` - صف ${std_grade}`;
                        }
                        if (std_branch_track && !rawSubject.includes('(')) {
                            dbTitle += ` (${std_branch_track})`;
                        }
                    }

                    // 1. البحث عن المادة (Course) أو إنشاؤها
                    let crsRes = await client.query('SELECT crs_id FROM my_schema.courses_tb WHERE crs_title = $1', [dbTitle]);
                    let crsId;

                    if (crsRes.rows.length > 0) {
                        crsId = crsRes.rows[0].crs_id;
                        // تحديث الصفوف المستهدفة للمادة الموجودة لضمان شمولها (اختياري)
                        await client.query('UPDATE my_schema.courses_tb SET crs_target_grades = $1 WHERE crs_id = $2', [targetGrades, crsId]);
                    } else {
                        const crsInsert = await client.query(`
                            INSERT INTO my_schema.courses_tb (crs_title, crs_target_grades, crs_target_branches, crs_default_price)
                            VALUES ($1, $2, $3, $4) RETURNING crs_id
                        `, [dbTitle, targetGrades, 'all', price]);
                        crsId = crsInsert.rows[0].crs_id;
                    }

                    // 2. البحث عن شعبة انتظار (Pending) موجودة بنفس الجنس
                    let ofrRes = await client.query(`
                        SELECT ofr_id FROM my_schema.offerings_tb 
                        WHERE crs_id = $1 AND ofr_status = 'pending' AND ofr_target_gender = $2
                    `, [crsId, targetGender]);

                    if (ofrRes.rows.length > 0) {
                        finalOfrId = ofrRes.rows[0].ofr_id;
                    } else {
                        // إنشاء شعبة انتظار جديدة
                        const ofrInsert = await client.query(`
                            INSERT INTO my_schema.offerings_tb (crs_id, ofr_start_date, ofr_price_override, ofr_capacity, ofr_status, ofr_target_gender)
                            VALUES ($1, CURRENT_DATE, $2, 100, 'pending', $3) RETURNING ofr_id
                        `, [crsId, price, targetGender]);
                        finalOfrId = ofrInsert.rows[0].ofr_id;
                    }
                    finalPrice = price;

                } else {
                    // ج- معالجة الدورات الموجودة مسبقاً (IDs)
                    finalOfrId = item;
                    const pRes = await client.query('SELECT ofr_price_override FROM my_schema.offerings_tb WHERE ofr_id = $1', [finalOfrId]);
                    finalPrice = pRes.rows[0]?.ofr_price_override || 0;
                }

                // 4. تسجيل الطالب في الشعبة (Enrollment)
                await client.query(`
                    INSERT INTO my_schema.enrollments_tb (std_id, ofr_id, enr_agreed_price, enr_status, enr_enrolled_on)
                    VALUES ($1, $2, $3, 'active', CURRENT_TIMESTAMP)
                `, [newStdId, finalOfrId, finalPrice]);
            }
        }

        await client.query('COMMIT');
        res.json({ success: true, message: 'تم إضافة الطالب وتسجيله بنجاح', std_code: stdCode });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Registration Error:", err);
        res.status(500).json({ message: 'فشل الحفظ: ' + err.message });
    } finally {
        client.release();
    }
});

// =================== جديد: API لجلب العروض المتاحة (فلتر حسب الصف) ===================
app.get('/api/offerings/active', async (req, res) => {
    try {
        const { grade, branch, gender } = req.query;
        if (!grade || !gender) return res.status(400).json({ error: 'Grade and Gender required' });

        const branchParam = branch || 'all';
        const numericGrade = parseInt(grade);
        const genderAllowed = [gender, 'Mix'];

        const query = `
            SELECT 
                o.ofr_id,
                c.crs_title,
                o.ofr_price_override AS price,
                o.ofr_status,
                o.ofr_target_gender,
                t.tch_first_name,
                t.tch_last_name
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            LEFT JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            WHERE o.ofr_status IN ('active', 'pending')
            AND o.ofr_target_gender = ANY($3::text[]) 
            
            -- تعديل شرط الصف الدراسي ليكون مرناً مع التأسيس
            AND (
                -- 1. تطابق الصف المباشر (للمنهاج)
                $1 = ANY(string_to_array(replace(c.crs_target_grades, ' ', ''), ','))
                OR c.crs_target_grades = 'external'
                OR 
                -- 2. إذا كانت المادة تأسيس، تظهر لجميع الطلاب من 1 لـ 9
                (c.crs_title LIKE '%تأسيس%' AND $4 BETWEEN 1 AND 9)
            )
            -- شرط الفرع
            AND (
                c.crs_target_branches = 'all' 
                OR c.crs_target_branches IS NULL
                OR $2 = ANY(string_to_array(replace(c.crs_target_branches, ' ', ''), ','))
            )
            ORDER BY c.crs_title ASC;
        `;

        // نرسل numericGrade كباراميتر رابع ($4)
        const result = await pool.query(query, [grade, branchParam, genderAllowed, numericGrade || 0]);
        
        // ... بقية الكود (الـ map) كما هو
        res.json(result.rows.map(row => ({
            id: row.ofr_id,
            title: row.crs_title, // نرجع العنوان الصافي من الداتابيز
            price: row.price,
            teacher: row.tch_first_name ? `أ. ${row.tch_first_name} ${row.tch_last_name || ''}` : 'قائمة انتظار',
            isPending: row.ofr_status === 'pending'
        })));

    } catch (err) {
        res.status(500).json({ error: 'Error fetching data' });
    }
});

// =================== د. تحديث بيانات الطالب (Edit) ===================
app.put('/api/students/update/:stdId', async (req, res) => {
    const { stdId } = req.params;
    const client = await pool.connect();
    
    try {
        const { 
            std_first_name, std_middle_name, std_last_name, std_family_name,
            std_gender, std_stage, std_grade, std_branch_track, std_age, 
            std_phone_primary, std_parent_phone, std_whatsapp_with_prefix, 
            std_address, std_notes 
        } = req.body;

        await client.query('BEGIN');

        // تحديث البيانات الأساسية
        await client.query(`
            UPDATE my_schema.students_tb SET 
                std_first_name = $1, std_middle_name = $2, std_last_name = $3, std_family_name = $4,
                std_gender = $5, std_stage = $6, std_grade = $7, std_branch_track = $8, std_age = $9,
                std_phone_primary = $10, std_parent_phone = $11, std_whatsapp_with_prefix = $12,
                std_address = $13, std_notes = $14
            WHERE std_id = $15
        `, [
            std_first_name, std_middle_name, std_last_name, std_family_name,
            std_gender, std_stage, std_grade || null, std_branch_track || null, std_age || null,
            std_phone_primary, std_parent_phone, std_whatsapp_with_prefix,
            std_address || null, std_notes || null, 
            stdId
        ]);

        // ملاحظة: تعديل المواد المسجلة يحتاج منطق منفصل، هنا نكتفي بتعديل البيانات الشخصية
        
        await client.query('COMMIT');
        res.json({ message: 'تم تحديث بيانات الطالب بنجاح' });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Update Error:', error);
        res.status(500).json({ message: 'فشل تحديث البيانات', error: error.message });
    } finally {
        client.release();
    }
});

// =================== هـ. حذف الطالب (Delete) ===================
app.delete('/api/students/delete/:stdId', async (req, res) => {
    const { stdId } = req.params;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. حذف الدفعات المرتبطة أولاً (إن وجدت)
        await client.query(`DELETE FROM my_schema.payments_tb WHERE inv_id IN (SELECT inv_id FROM my_schema.invoices_tb WHERE enr_id IN (SELECT enr_id FROM my_schema.enrollments_tb WHERE std_id = $1))`, [stdId]);
        
        // 2. حذف الفواتير
        await client.query(`DELETE FROM my_schema.invoices_tb WHERE enr_id IN (SELECT enr_id FROM my_schema.enrollments_tb WHERE std_id = $1)`, [stdId]);

        // 3. حذف التسجيلات (Enrollments)
        await client.query(`DELETE FROM my_schema.enrollments_tb WHERE std_id = $1`, [stdId]);

        // 4. أخيراً حذف الطالب
        const result = await client.query(`DELETE FROM my_schema.students_tb WHERE std_id = $1`, [stdId]);

        if (result.rowCount === 0) {
            throw new Error('الطالب غير موجود');
        }

        await client.query('COMMIT');
        res.json({ message: 'تم حذف الطالب وجميع سجلاته بنجاح' });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Delete Error:', error);
        res.status(500).json({ message: 'فشل حذف الطالب', error: error.message });
    } finally {
        client.release();
    }
});

// =================== التقرير اليومي في ايرادات اليوم في داشبورد ===================
app.get('/api/dailyReport', async (req, res) => {
    const client = await pool.connect();
    try {
        // الإيرادات اليوم
        const incomesRes = await client.query(`
            SELECT 
                TO_CHAR(p.pay_date, 'HH24:MI:SS') AS time,
                s.std_first_name || ' ' || COALESCE(s.std_middle_name,'') || ' ' || COALESCE(s.std_last_name,'') || ' ' || COALESCE(s.std_family_name,'') AS name,
                p.pay_amount AS amount,
                p.pay_method AS method
            FROM my_schema.payments_tb p
            JOIN my_schema.invoices_tb i ON p.inv_id = i.inv_id
            JOIN my_schema.enrollments_tb e ON i.enr_id = e.enr_id
            JOIN my_schema.students_tb s ON e.std_id = s.std_id
            WHERE DATE(p.pay_date) = CURRENT_DATE
            ORDER BY p.pay_date
        `);

        // المصاريف اليوم
        const expensesRes = await client.query(`
            SELECT 
                TO_CHAR(exp_date, 'HH24:MI:SS') AS time,
                exp_title AS name,
                exp_amount AS amount,
                exp_category AS method
            FROM my_schema.expenses_tb
            WHERE DATE(exp_date) = CURRENT_DATE
            ORDER BY exp_date
        `);

        // دمج الإيرادات والمصاريف
        const data = [
            ...incomesRes.rows.map(r => ({ type: 'income', ...r })),
            ...expensesRes.rows.map(r => ({ type: 'expense', ...r }))
        ];

        // ترتيب حسب الوقت
        data.sort((a,b) => a.time.localeCompare(b.time));

        res.json(data);
    } catch (err) {
        console.error('DailyReport Error:', err);
        res.status(500).json({ message: 'حدث خطأ في السيرفر' });
    } finally {
        client.release();
    }
});


// =================== 8. APIs المدرسين (Teachers) ===================
// GET: جلب جميع المدرسين لعرضهم في الجدول
// server.js
app.get('/api/teachers', async (req, res) => {
    try {
        const query = `
            SELECT 
                tch_id, 
                tch_code,
                tch_first_name, 
                tch_middle_name,
                tch_family_name, 
                tch_specialization, 
                tch_teaching_stages, 
                tch_phone_primary, 
                tch_agreed_percentage
            FROM my_schema.teachers_tb
            WHERE is_deleted = FALSE  -- جلب غير المؤرشفين فقط
            ORDER BY tch_created_at DESC;
        `;
        
        const result = await pool.query(query);
        res.status(200).json(result.rows);

    } catch (err) {
        console.error('Error fetching teachers:', err);
        res.status(500).json({ error: 'حدث خطأ في السيرفر أثناء جلب البيانات' });
    }
});

// DELETE: حذف مدرس
app.delete('/api/teachers/:id', async (req, res) => {
    const { id } = req.params;

    try {
        // بدلاً من DELETE نستخدم UPDATE
        const query = `
            UPDATE my_schema.teachers_tb 
            SET is_deleted = TRUE 
            WHERE tch_id = $1 
            RETURNING tch_id;
        `;
        
        const result = await pool.query(query, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({ success: false, message: 'المدرس غير موجود' });
        }

        res.json({ success: true, message: 'تم أرشفة المدرس بنجاح (إخفاؤه من القائمة)' });

    } catch (err) {
        console.error('Archive Error:', err);
        res.status(500).json({ success: false, message: 'حدث خطأ أثناء الأرشفة' });
    }
});


// ==========================================
// 1. إضافة مدرس (معدلة لتقبل مواد متعددة)
// ==========================================
app.post('/api/teachers', async (req, res) => {
    const client = await pool.connect();
    try {
        const { firstName, middleName, lastName, familyName, phone, whatsappPrefix, whatsappNum, specialization, percentage, teachingStages, notes, schedule } = req.body;

        const generatedCode = 'TCH-' + Math.floor(1000 + Math.random() * 9000);
        const fullWhatsapp = whatsappNum ? `${whatsappPrefix.replace('+', '00')}${whatsappNum}` : null;
        
        // تحويل المصفوفات لنصوص للتخزين
        const stagesString = JSON.stringify(teachingStages);
        // التعديل: تخزين المواد كمصفوفة نصية (JSON) أو مفصولة بفواصل
        const specsString = Array.isArray(specialization) ? specialization.join(',') : specialization;

        await client.query('BEGIN');

        const insertQuery = `
            INSERT INTO my_schema.teachers_tb 
            (tch_code, tch_first_name, tch_middle_name, tch_last_name, tch_family_name, tch_phone_primary, tch_phone_secondary, tch_specialization, tch_agreed_percentage, tch_teaching_stages, tch_notes)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING tch_id`;

        const resDb = await client.query(insertQuery, [
            generatedCode, firstName, middleName, lastName, familyName, phone, fullWhatsapp, specsString, percentage, stagesString, notes
        ]);
        const newId = resDb.rows[0].tch_id;

        if (schedule?.length > 0) {
            for (const slot of schedule) {
                await client.query('INSERT INTO my_schema.teacher_availability_tb (tch_id, avl_day_of_week, avl_start_time, avl_end_time) VALUES ($1, $2, $3, $4)', [newId, slot.day, slot.start, slot.end]);
            }
        }

        await client.query('COMMIT');
        res.status(201).json({ success: true, message: 'تم الإضافة بنجاح' });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    } finally { client.release(); }
});

// ==========================================
// 2. جلب بيانات مدرس واحد (للتعديل)
// ==========================================
app.get('/api/teachers/:id', async (req, res) => {
    try {
        const { id } = req.params;
        // جلب بيانات المدرس
        const teacherRes = await pool.query('SELECT * FROM my_schema.teachers_tb WHERE tch_id = $1', [id]);
        if (teacherRes.rows.length === 0) return res.status(404).json({ message: 'المدرس غير موجود' });

        // جلب الجدول الزمني
        const scheduleRes = await pool.query('SELECT * FROM my_schema.teacher_availability_tb WHERE tch_id = $1', [id]);

        const teacher = teacherRes.rows[0];
        teacher.availability = scheduleRes.rows; // دمج الجدول مع بيانات المدرس
        
        res.json(teacher);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// ==========================================
// 3. تحديث بيانات مدرس (PUT)
// ==========================================
app.put('/api/teachers/:id', async (req, res) => {
    const client = await pool.connect();
    try {
        const { id } = req.params;
        const { firstName, middleName, lastName, familyName, phone, whatsappPrefix, whatsappNum, specialization, percentage, teachingStages, notes, schedule } = req.body;

        const fullWhatsapp = whatsappNum ? `${whatsappPrefix.replace('+', '00')}${whatsappNum}` : null;
        const stagesString = JSON.stringify(teachingStages);
        const specsString = Array.isArray(specialization) ? specialization.join(',') : specialization;

        await client.query('BEGIN');

        // 1. تحديث بيانات المدرس
        const updateQuery = `
            UPDATE my_schema.teachers_tb SET
            tch_first_name = $1, tch_middle_name = $2, tch_last_name = $3, tch_family_name = $4,
            tch_phone_primary = $5, tch_phone_secondary = $6, tch_specialization = $7,
            tch_agreed_percentage = $8, tch_teaching_stages = $9, tch_notes = $10
            WHERE tch_id = $11`;

        await client.query(updateQuery, [
            firstName, middleName, lastName, familyName, phone, fullWhatsapp, specsString, percentage, stagesString, notes, id
        ]);

        // 2. تحديث الجدول الزمني (حذف القديم وإضافة الجديد)
        await client.query('DELETE FROM my_schema.teacher_availability_tb WHERE tch_id = $1', [id]);
        
        if (schedule?.length > 0) {
            for (const slot of schedule) {
                await client.query('INSERT INTO my_schema.teacher_availability_tb (tch_id, avl_day_of_week, avl_start_time, avl_end_time) VALUES ($1, $2, $3, $4)', [id, slot.day, slot.start, slot.end]);
            }
        }

        await client.query('COMMIT');
        res.json({ success: true, message: 'تم التعديل بنجاح' });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    } finally { client.release(); }
});

// GET: جلب قائمة المدرسين الذين لديهم دوام اليوم
app.get('/api/dailyTeachers', async (req, res) => {
    try {
        const query = `
            SELECT 
                t.tch_first_name, 
                t.tch_middle_name, 
                t.tch_family_name,
                t.tch_specialization, 
                t.tch_phone_primary,
                s.avl_start_time,
                s.avl_end_time
            FROM my_schema.teachers_tb t
            JOIN my_schema.teacher_availability_tb s ON t.tch_id = s.tch_id
            WHERE t.is_deleted = FALSE
            AND s.avl_day_of_week = CASE EXTRACT(DOW FROM CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Gaza')
                WHEN 0 THEN 'الأحد'
                WHEN 1 THEN 'الإثنين'
                WHEN 2 THEN 'الثلاثاء'
                WHEN 3 THEN 'الأربعاء'
                WHEN 4 THEN 'الخميس'
                WHEN 5 THEN 'الجمعة'
                WHEN 6 THEN 'السبت'
            END
            ORDER BY s.avl_start_time ASC; -- ترتيب حسب وقت الحضور
        `;

        const result = await pool.query(query);
        res.json(result.rows);

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'خطأ في جلب بيانات المدرسين' });
    }
});

// ====================================================
// ====================================================
// GET: جلب القاعات (للتعبئة في القائمة)
app.get('/api/rooms', async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM my_schema.rooms_tb ORDER BY rom_name");
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET: جلب المواد (Courses) - سنحتاجها لنختار منها بناءً على المدرس
app.get('/api/courses', async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM my_schema.courses_tb ORDER BY crs_title");
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/offerings', async (req, res) => {
    const client = await pool.connect();
    try {
        const { courseId, teacherId, roomId, price, capacity, startDate, days, startTime, endTime } = req.body;

        await client.query('BEGIN');

        // 1. إدخال الشعبة في offerings_tb
        const offeringQuery = `
            INSERT INTO my_schema.offerings_tb 
            (crs_id, tch_id, rom_id, ofr_start_date, ofr_price_override, ofr_capacity, ofr_status)
            VALUES ($1, $2, $3, $4, $5, $6, 'active')
            RETURNING ofr_id
        `;
        const ofrRes = await client.query(offeringQuery, [courseId, teacherId, roomId, startDate, price, capacity]);
        const newOfrId = ofrRes.rows[0].ofr_id;

        // 2. إدخال الجدول في offering_schedules_tb
        // بنكرر نفس الوقت لكل الأيام المختارة (مثلاً سبت واثنين نفس الساعة)
        const scheduleQuery = `
            INSERT INTO my_schema.offering_schedules_tb (ofr_id, sch_day_of_week, sch_start_time, sch_end_time)
            VALUES ($1, $2, $3, $4)
        `;

        for (const day of days) {
            await client.query(scheduleQuery, [newOfrId, day, startTime, endTime]);
        }

        await client.query('COMMIT');
        res.json({ success: true, message: 'تم فتح الشعبة بنجاح' });

    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ success: false, message: err.message });
    } finally { client.release(); }
});

// GET: جلب الأوقات المتاحة للمدرس (Smart Slots)
app.get('/api/teachers/:id/available-slots', async (req, res) => {
    try {
        const { id } = req.params;

        // 1. جلب ساعات الدوام (Availability)
        // مثال: الأحد 12:00 - 18:00
        const availRes = await pool.query(`
            SELECT avl_day_of_week, avl_start_time, avl_end_time 
            FROM my_schema.teacher_availability_tb 
            WHERE tch_id = $1 
            ORDER BY avl_day_of_week
        `, [id]);

        // 2. جلب الحصص المشغولة (Bookings)
        // مثال: الأحد 14:00 - 16:00
        const bookedRes = await pool.query(`
            SELECT s.sch_day_of_week, s.sch_start_time, s.sch_end_time
            FROM my_schema.offering_schedules_tb s
            JOIN my_schema.offerings_tb o ON s.ofr_id = o.ofr_id
            WHERE o.tch_id = $1 AND o.ofr_status = 'active'
        `, [id]);

        const availability = availRes.rows;
        const bookings = bookedRes.rows;

        // 3. الخوارزمية: طرح المشغول من المتاح
        let freeSlots = [];

        // نلف على كل فترة دوام
        availability.forEach(avl => {
            const day = avl.avl_day_of_week;
            
            // الفترات المتاحة مبدئياً هي فترة الدوام كاملة
            // سنقوم بتقطيعها إذا وجدنا حجز
            let currentSlots = [{ 
                start: avl.avl_start_time.substring(0, 5), 
                end: avl.avl_end_time.substring(0, 5) 
            }];

            // نجيب الحجوزات اللي في نفس هذا اليوم
            const dayBookings = bookings.filter(b => b.sch_day_of_week === day);

            // عملية التقطيع (Subtract Time Ranges)
            dayBookings.forEach(book => {
                const bStart = book.sch_start_time.substring(0, 5);
                const bEnd = book.sch_end_time.substring(0, 5);

                const nextSlots = [];
                
                currentSlots.forEach(slot => {
                    // حالات التداخل
                    if (bEnd <= slot.start || bStart >= slot.end) {
                        // لا يوجد تداخل، تبقى الفترة كما هي
                        nextSlots.push(slot);
                    } else {
                        // يوجد تداخل، نقسم الفترة
                        
                        // الجزء اللي قبل الحجز (إذا وجد)
                        if (slot.start < bStart) {
                            nextSlots.push({ start: slot.start, end: bStart });
                        }
                        
                        // الجزء اللي بعد الحجز (إذا وجد)
                        if (slot.end > bEnd) {
                            nextSlots.push({ start: bEnd, end: slot.end });
                        }
                    }
                });
                currentSlots = nextSlots;
            });

            // نضيف النتائج النهائية للقائمة
            currentSlots.forEach(slot => {
                freeSlots.push({ day: day, start: slot.start, end: slot.end });
            });
        });

        res.json(freeSlots);

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// POST: اقتراح جدول ذكي (Auto-Scheduler)
app.post('/api/teachers/suggest-schedule', async (req, res) => {
    try {
        // أضفنا subjectName و studentGrade للبيانات المرسلة
        const { teacherId, sessionsCount, totalWeeklyHours, subjectName, studentGrade } = req.body;

        // 1. تحديد "نطاق الصفوف المستهدفة" بناءً على نوع المادة
        let targetGrades = [];
        const isFoundation = subjectName && subjectName.includes("تأسيس");

        if (isFoundation) {
            // إذا كانت تأسيس، النطاق هو من 1 إلى 9
            targetGrades = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
        } else {
            // إذا مادة عادية، النطاق هو صف الطالب فقط
            targetGrades = [studentGrade];
        }

        // 2. حساب مدة الحصة المطلوبة بالدقائق
        const sessionDurationMinutes = (totalWeeklyHours / sessionsCount) * 60;

        // 3. جلب أوقات الفراغ الصافية (الدالة المساعدة التي طرحناها سابقاً)
        const calculatedFreeSlots = await getTeacherFreeSlots(teacherId); 

        // 4. الفلترة الذكية للأوقات
        const validOptions = [];
        calculatedFreeSlots.forEach(slot => {
            const startMin = timeToMinutes(slot.start);
            const endMin = timeToMinutes(slot.end);
            const availableDuration = endMin - startMin;

            if (availableDuration >= sessionDurationMinutes) {
                const suggestedEndMin = startMin + sessionDurationMinutes;
                
                validOptions.push({
                    day: slot.day,
                    start: minutesToTime(startMin),
                    end: minutesToTime(suggestedEndMin),
                    maxAvailable: minutesToTime(availableDuration)
                });
            }
        });

        // 5. التحقق من كفاية الأيام
        const availableDaysCount = new Set(validOptions.map(o => o.day)).size;

        if (availableDaysCount < sessionsCount) {
            return res.json({
                success: false,
                message: `المدرس متاح في ${availableDaysCount} أيام فقط، والمطلوب ${sessionsCount} أيام.`
            });
        }

        // 6. النجاح: إرجاع المقترحات مع "تأكيد النطاق"
        res.json({
            success: true,
            suggestions: validOptions,
            sessionDuration: totalWeeklyHours / sessionsCount,
            appliedGrades: targetGrades, // نرسل النطاق الذي تم اعتماده للتأكيد
            courseType: isFoundation ? "تأسيس (مشترك 1-9)" : "منهاج (خاص)"
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

// ============ baraa - منظم ومصحح ==================
app.get('/api/offerings/finished', async (req, res) => {
    try {
        const query = `
            SELECT o.ofr_id, c.crs_title, (t.tch_first_name || ' ' || t.tch_family_name) as teacher_name, r.rom_name,
            (SELECT COUNT(*) FROM my_schema.enrollments_tb WHERE ofr_id = o.ofr_id) as student_count
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON o.rom_id = r.rom_id
            WHERE o.ofr_status = 'finished'
            ORDER BY o.ofr_id DESC;
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) { res.status(500).json([]); }
});

// 1. الإحصائيات العامة (يجب أن يكون في الأعلى لأنه مسار ثابت)
app.get('/api/admin/stats', async (req, res) => {
    try {
        const stats = await pool.query(`
            SELECT 
                (SELECT COUNT(*) FROM my_schema.offerings_tb WHERE ofr_status = 'active') as active_count,
                (SELECT COUNT(*) FROM my_schema.offerings_tb WHERE ofr_status = 'pending') as pending_count,
                (SELECT COUNT(*) FROM my_schema.rooms_tb) as total_rooms,
                (SELECT COUNT(DISTINCT rom_id) FROM my_schema.offerings_tb WHERE ofr_status = 'active') as occupied_rooms_count
            FROM my_schema.offerings_tb LIMIT 1
        `);
        
        const data = stats.rows[0] || { active_count: 0, pending_count: 0, total_rooms: 0, occupied_rooms_count: 0 };
        const occupancyRate = data.total_rooms > 0 
            ? ((data.occupied_rooms_count / data.total_rooms) * 100).toFixed(0) 
            : 0;

        res.json({
            active_count: data.active_count,
            pending_count: data.pending_count,
            occupancy_rate: occupancyRate
        });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// 2. القوائم المنسدلة للمودال
app.get('/api/dropdowns', async (req, res) => {
    try {
        const teachers = await pool.query(`SELECT tch_id, tch_first_name, tch_family_name FROM my_schema.teachers_tb WHERE is_deleted = false`);
        const rooms = await pool.query(`SELECT rom_id, rom_name, rom_capacity FROM my_schema.rooms_tb`);
        res.json({ teachers: teachers.rows, rooms: rooms.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// 3. جلب الشُعب النشطة (مسار ثابت - يجب أن يسبق مسار :grade)
app.get('/api/active-offerings-list', async (req, res) => {
    try {
        const query = `
            SELECT 
                o.ofr_id, 
                o.crs_id,           -- أضفنا هذا للدمج
                o.tch_id,           -- أضفنا هذا للدمج
                o.ofr_target_gender, -- العمود المفقود الذي سبب المشكلة
                c.crs_title, 
                (t.tch_first_name || ' ' || t.tch_family_name) as teacher_name, 
                r.rom_name,
                (SELECT string_agg(sch_day_of_week || ' (' || LEFT(sch_start_time::text, 5) || ')', ' | ') 
                 FROM my_schema.offering_schedules_tb WHERE ofr_id = o.ofr_id) as schedule
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON o.rom_id = r.rom_id
            WHERE o.ofr_status = 'active';
        `;
        const result = await pool.query(query);
        res.status(200).json(result.rows);
    } catch (err) {
        console.error("Error in active list:", err.message);
        res.status(500).json({ error: "خطأ في السيرفر" });
    }
});

app.post('/api/offerings/merge', async (req, res) => {
    const { sourceOfrId, crsId, tchId, currentGender } = req.body;
    const client = await pool.connect(); // استخدام client للتعامل مع الترانزاكشن

    try {
        await client.query('BEGIN'); // بدء العملية

        // 1. البحث عن "المجموعة المقابلة" (الجنس الآخر لنفس المدرس والمادة)
        const targetGender = currentGender === 'M' ? 'F' : 'M';
        const findTargetQuery = `
            SELECT ofr_id FROM my_schema.offerings_tb 
            WHERE crs_id = $1 AND tch_id = $2 AND ofr_target_gender = $3 AND ofr_status = 'active'
            LIMIT 1;
        `;
        const targetResult = await client.query(findTargetQuery, [crsId, tchId, targetGender]);

        if (targetResult.rows.length === 0) {
            throw new Error(`لم يتم العثور على مجموعة ${targetGender === 'M' ? 'ذكور' : 'إناث'} مطابقة لدمجها.`);
        }

        const targetOfrId = targetResult.rows[0].ofr_id;

        // 2. نقل جميع الطلاب من المجموعة "المصدر" إلى المجموعة "المستهدفة"
        const transferStudentsQuery = `
            UPDATE my_schema.enrollments_tb 
            SET ofr_id = $1 
            WHERE ofr_id = $2;
        `;
        await client.query(transferStudentsQuery, [targetOfrId, sourceOfrId]);

        // 3. تحديث المجموعة المستهدفة لتصبح "مختلطة" (Mix)
        const updateTargetGenderQuery = `
            UPDATE my_schema.offerings_tb 
            SET ofr_target_gender = 'Mix' 
            WHERE ofr_id = $1;
        `;
        await client.query(updateTargetGenderQuery, [targetOfrId]);

        // 4. إغلاق (أو أرشفة) المجموعة القديمة التي أصبحت فارغة
        const deactivateSourceQuery = `
            UPDATE my_schema.offerings_tb 
            SET ofr_status = 'finished' 
            WHERE ofr_id = $1;
        `;
        await client.query(deactivateSourceQuery, [sourceOfrId]);

        await client.query('COMMIT'); // اعتماد التغييرات
        res.status(200).json({ success: true, message: "تم الدمج بنجاح وتحويل المجموعة لمختلطة" });

    } catch (err) {
        await client.query('ROLLBACK'); // التراجع في حال الخطأ
        console.error("Merge Error:", err.message);
        res.status(400).json({ success: false, message: err.message });
    } finally {
        client.release();
    }
});

app.post('/api/offerings/split', async (req, res) => {
    const { originalOfrId, newRoomId, newStartTime, newDay } = req.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. جلب بيانات الدورة الأصلية
        const origRes = await client.query(
            `SELECT crs_id, tch_id, ofr_price_override, ofr_capacity FROM my_schema.offerings_tb WHERE ofr_id = $1`,
            [originalOfrId]
        );

        if (origRes.rows.length === 0) throw new Error("الدورة الأصلية غير موجودة");
        const orig = origRes.rows[0];

        // 2. إنشاء عرض جديد للإناث (الحالة active)
        const newOfrResult = await client.query(`
            INSERT INTO my_schema.offerings_tb 
            (crs_id, tch_id, rom_id, ofr_target_gender, ofr_price_override, ofr_capacity, ofr_status)
            VALUES ($1, $2, $3, 'F', $4, $5, 'active')
            RETURNING ofr_id`,
            [orig.crs_id, orig.tch_id, newRoomId, orig.ofr_price_override, orig.ofr_capacity]
        );
        const newOfrId = newOfrResult.rows[0].ofr_id;

        // 3. إضافة الجدول الزمني (مع التأكد من فورمات الوقت)
        // ملاحظة: قمت بإضافة sch_end_time تلقائياً (بعد ساعة من البدء) لتجنب أخطاء الـ Null
        await client.query(`
            INSERT INTO my_schema.offering_schedules_tb (ofr_id, sch_day_of_week, sch_start_time, sch_end_time)
            VALUES ($1, $2, $3, ($3::time + interval '1 hour')::time)`,
            [newOfrId, newDay || 'غير محدد', newStartTime]
        );

        // 4. نقل الإناث فقط
        const moveRes = await client.query(`
            UPDATE my_schema.enrollments_tb
            SET ofr_id = $1
            WHERE ofr_id = $2 
            AND std_id IN (SELECT std_id FROM my_schema.students_tb WHERE std_gender = 'F')`,
            [newOfrId, originalOfrId]
        );

        // 5. تحويل المجموعة الأصلية لذكور
        await client.query(`UPDATE my_schema.offerings_tb SET ofr_target_gender = 'M' WHERE ofr_id = $1`, [originalOfrId]);

        await client.query('COMMIT');
        res.json({ success: true, movedCount: moveRes.rowCount });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("Split Server Error:", err.stack); // هذا سيطبع لك الخطأ بالتفصيل في الكونسول
        res.status(500).json({ success: false, message: err.message });
    } finally {
        client.release();
    }
});

// 4. جلب مواد الانتظار (مسار ثابت - يجب أن يسبق مسار :grade)
app.get('/api/offerings/pending', async (req, res) => {
    try {
        const query = `
            SELECT 
                o.ofr_id, c.crs_title, c.crs_default_price::float, 
                COUNT(CASE WHEN s.std_gender = 'M' THEN 1 END)::int as male_count,
                COUNT(CASE WHEN s.std_gender = 'F' THEN 1 END)::int as female_count,
                COUNT(en.enr_id)::int as total_count,
                (SELECT MIN(enr_enrolled_on) FROM my_schema.enrollments_tb WHERE ofr_id = o.ofr_id) as first_reg_date
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            LEFT JOIN my_schema.enrollments_tb en ON o.ofr_id = en.ofr_id
            LEFT JOIN my_schema.students_tb s ON en.std_id = s.std_id
            WHERE o.ofr_status = 'pending'
            GROUP BY o.ofr_id, c.crs_title, c.crs_default_price;
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) { res.status(500).json([]); }
});

// 5. المدرسين المؤهلين (البحث الذكي - يتجاهل التاء المربوطة والهمزات)
app.get('/api/offerings/:ofrId/qualified-teachers', async (req, res) => {
    try {
        const { ofrId } = req.params;

        // 1. جلب تفاصيل المادة
        const offeringRes = await pool.query(`
            SELECT c.crs_title, c.crs_target_grades 
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            WHERE o.ofr_id = $1
        `, [ofrId]);

        if (offeringRes.rows.length === 0) return res.json([]);
        const { crs_title, crs_target_grades } = offeringRes.rows[0];

        const isFoundation = crs_title.includes('تأسيس') || crs_title.includes('تاسيس');

        // 2. دالة تنظيف النصوص العربية (أ، إ، آ -> ا) و (ة -> ه)
        const normalizeSQL = (col) => {
            return `replace(replace(replace(replace(${col}, 'أ','ا'), 'إ','ا'), 'آ','ا'), 'ة','ه')`;
        };

        // 3. بناء الاستعلام الذكي
        const query = `
            SELECT tch_id, tch_first_name, tch_family_name, tch_specialization 
            FROM my_schema.teachers_tb 
            WHERE is_deleted = false 
            
            -- أ. شرط الصفوف: لو تأسيس يظهر الكل، لو مادة عادية يطابق الصف
            AND (
                $2 = true 
                OR 
                (tch_teaching_stages::text ILIKE '%' || $3 || '%')
            )

            -- ب. شرط التخصص (حل مشكلة الفواصل):
            AND (
                -- 1. نبحث إذا كان أي تخصص من تخصصات المدرس موجود في اسم المادة
                EXISTS (
                    SELECT 1 
                    FROM unnest(string_to_array(tch_specialization, ',')) AS spec
                    WHERE ${normalizeSQL('$1')} ILIKE '%' || ${normalizeSQL('trim(spec)')} || '%'
                )
                OR 
                -- 2. أو إذا كان اسم المادة يحتوي على كلمات تشبه اسم المدرس أو تخصصاته (دقة إضافية)
                (${normalizeSQL("(tch_first_name || ' ' || tch_family_name || ' ' || COALESCE(tch_specialization, ''))")} ILIKE '%' || ${normalizeSQL("split_part($1, ' ', 1)")} || '%')
            )
            
            ORDER BY tch_first_name ASC
        `;

        // $1: اسم المادة، $2: هل هي تأسيس، $3: الصف المستهدف (أول صف من القائمة)
        const targetGrade = crs_target_grades.split(',')[0].trim();
        const qualifiedTeachers = await pool.query(query, [crs_title, isFoundation, targetGrade]);

        res.json(qualifiedTeachers.rows);

    } catch (err) { 
        console.error(err);
        res.status(400).json({ error: err.message }); 
    }
});

// 6. الفلترة حسب الصف (هذا يوضع في الأخر لأنه عام جداً)
app.get('/api/offerings/:grade', async (req, res) => {
    const { grade } = req.params;
    if (!grade || grade === 'active' || grade === 'pending') return; // حماية إضافية
    // كود الفلترة الخاص بك هنا...
    res.json({ message: "Filtering for grade " + grade });
});

// 7. جلب دوام المدرس
app.get('/api/teachers/:tchId/full-schedule', async (req, res) => {
    try {
        const { tchId } = req.params;

        // 1. جلب ساعات العمل الكلية للمدرس (المساحة المتاحة أصلاً)
        const availability = await pool.query(
            `SELECT avl_day_of_week, 
                    TO_CHAR(avl_start_time, 'HH24:MI') as avl_start_time, 
                    TO_CHAR(avl_end_time, 'HH24:MI') as avl_end_time 
             FROM my_schema.teacher_availability_tb WHERE tch_id = $1`, [tchId]
        );

        // 2. جلب الحصص "المشغولة" فقط
        // قمنا بتعديل الشرط لضمان سحب الدورات التي حالتها 'active' فقط
        // إذا تحولت الدورة إلى 'finished' أو 'completed' أو 'cancelled'، فلن تظهر هنا
        const busySlots = await pool.query(
            `SELECT s.sch_day_of_week, 
                    TO_CHAR(s.sch_start_time, 'HH24:MI') as sch_start_time, 
                    TO_CHAR(s.sch_end_time, 'HH24:MI') as sch_end_time 
             FROM my_schema.offering_schedules_tb s
             JOIN my_schema.offerings_tb o ON s.ofr_id = o.ofr_id
             WHERE o.tch_id = $1 
               AND o.ofr_status = 'active' 
             ORDER BY s.sch_day_of_week, s.sch_start_time`, [tchId]
        );

        // النتيجة: إذا كانت الدورة 'finished'، سيعود مصفوفة busy_slots بدون هذا الوقت،
        // وبالتالي سيظهر الوقت كـ "فراغ" ضمن ساعات العمل الكلية.
        res.json({ 
            working_hours: availability.rows, 
            busy_slots: busySlots.rows 
        });

    } catch (err) { 
        console.error("Error fetching schedule:", err);
        res.status(500).json({ error: "Internal Server Error" }); 
    }
});

app.post('/api/offerings/activate', async (req, res) => {
    const client = await pool.connect();
    try {
        const { offeringId, teacherId, roomId, startDate, schedules } = req.body;
        
        await client.query('BEGIN');

        // 1. تحديث بيانات الشعبة الأساسية
        await client.query(
            `UPDATE my_schema.offerings_tb 
             SET tch_id = $1, rom_id = $2, ofr_start_date = $3, ofr_status = 'active'
             WHERE ofr_id = $4`,
            [teacherId, roomId, startDate, offeringId]
        );

        // 2. حذف المواعيد القديمة
        await client.query(`DELETE FROM my_schema.offering_schedules_tb WHERE ofr_id = $1`, [offeringId]);

        // 3. معالجة وإدخال المواعيد الجديدة
        for (const sch of schedules) {
            // التأكد من وجود مدة زمنية لمنع خطأ 14:00 إلى 14:00
            const durationHours = parseFloat(sch.duration) || 0;
            if (durationHours <= 0) {
                throw new Error(`يجب تحديد مدة زمنية صالحة ليوم ${sch.day}`);
            }

            // حساب وقت النهاية باستخدام ضرب الـ interval لضمان الدقة
            const timeCalc = await client.query(
                `SELECT 
                    ($1::time) as start_t, 
                    ($1::time + ($2 * interval '1 hour')) as end_t`,
                [sch.startTime, durationHours]
            );
            
            const { start_t, end_t } = timeCalc.rows[0];

            // --- فحص تضارب القاعة أو المدرس ---
            const conflictCheck = await client.query(
                `SELECT s.sch_id FROM my_schema.offering_schedules_tb s
                 JOIN my_schema.offerings_tb o ON s.ofr_id = o.ofr_id
                 WHERE s.sch_day_of_week = $1
                 AND (o.rom_id = $2 OR o.tch_id = $3)
                 AND (
                    (s.sch_start_time, s.sch_end_time) OVERLAPS ($4::time, $5::time)
                 )`,
                [sch.day, roomId, teacherId, start_t, end_t]
            );

            if (conflictCheck.rows.length > 0) {
                throw new Error(`تعارض في الموعد: يوم ${sch.day} من ${start_t} إلى ${end_t}`);
            }

            // إدخال الموعد
            await client.query(
                `INSERT INTO my_schema.offering_schedules_tb 
                 (ofr_id, sch_day_of_week, sch_start_time, sch_end_time) 
                 VALUES ($1, $2, $3, $4)`,
                [offeringId, sch.day, start_t, end_t]
            );
        }

        await client.query('COMMIT');
        res.status(200).json({ message: "تم التفعيل بنجاح" });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error("Error activating offering:", error);
        res.status(400).json({ error: error.message });
    } finally {
        client.release();
    }
});

// تغيير حالة الشعبة (مثلاً من active إلى finished)
app.patch('/api/offerings/:ofrId/status', async (req, res) => {
    try {
        const { ofrId } = req.params;
        const { status } = req.body;


        const result = await pool.query(
            `UPDATE my_schema.offerings_tb 
             SET ofr_status = $1 
             WHERE ofr_id = $2 
             RETURNING *`,
            [status, ofrId]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({ error: "الشعبة غير موجودة" });
        }

        res.json({ success: true, message: "تمت الأرشفة بنجاح" });
    } catch (err) {
        res.status(500).json({ error: "Database error", details: err.message });
    }
});

// جلب قائمة طلاب الشعبة مع وضعهم المالي
app.get('/api/offerings/:ofrId/students', async (req, res) => {
    try {
        const { ofrId } = req.params;
        
        // جلب بيانات الطالب + حساب المتبقي عليه (الرصيد) مباشرة من الداتا بيز
        const query = `
            SELECT 
                en.enr_id, 
                concat_ws(' ', std_first_name, std_middle_name, std_last_name, std_family_name) as std_name,
                (
                    COALESCE((SELECT SUM(inv_total_amount) FROM my_schema.invoices_tb WHERE enr_id = en.enr_id AND inv_status != 'cancelled'), 0) 
                    - 
                    COALESCE((SELECT SUM(p.pay_amount) FROM my_schema.payments_tb p JOIN my_schema.invoices_tb i ON p.inv_id = i.inv_id WHERE i.enr_id = en.enr_id), 0)
                ) as remaining_debt
            FROM my_schema.enrollments_tb en
            JOIN my_schema.students_tb s ON en.std_id = s.std_id
            WHERE en.ofr_id = $1 
            AND en.enr_status = 'active'
            ORDER BY s.std_first_name ASC;
        `;

        const result = await pool.query(query, [ofrId]);
        res.json(result.rows);

    } catch (err) {
        console.error("SQL Error Details:", err);
        res.status(500).json({ 
            error: true, 
            message: err.message 
        });
    }
});

// 2. حذف طالب من مساق (بشرط تصفية الحساب)
app.delete('/api/enrollments/:enrId', async (req, res) => {
    const { enrId } = req.params;
    const { force } = req.query; // يستقبل ?force=true من الفرونت

    const client = await pool.connect(); 

    try {
        await client.query('BEGIN'); 

        // 1. الفحص: هل عليه ديون؟ (إذا لم يكن الحذف قسرياً)
        if (force !== 'true') {
            const checkDebt = await client.query(`
                SELECT COUNT(*) as count 
                FROM my_schema.invoices_tb 
                WHERE enr_id = $1 AND inv_status != 'cancelled'
            `, [enrId]);

            if (parseInt(checkDebt.rows[0].count) > 0) {
                await client.query('ROLLBACK');
                return res.status(400).json({ 
                    error: true, 
                    code: 'HAS_DEBT', 
                    message: 'يوجد مطالبات مالية. يجب تأكيد حذف الديون أولاً.' 
                });
            }
        }

        // 2. التنظيف (الحذف القسري أو العادي الآمن)
        // حذف المدفوعات المرتبطة بفواتير هذا التسجيل
        await client.query(`
            DELETE FROM my_schema.payments_tb 
            WHERE inv_id IN (SELECT inv_id FROM my_schema.invoices_tb WHERE enr_id = $1)
        `, [enrId]);

        // حذف الفواتير (المطالبات)
        await client.query(`
            DELETE FROM my_schema.invoices_tb WHERE enr_id = $1
        `, [enrId]);

        // 3. حذف التسجيل
        const deleteResult = await client.query(`
            DELETE FROM my_schema.enrollments_tb WHERE enr_id = $1 RETURNING *
        `, [enrId]);

        if (deleteResult.rowCount === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ message: 'سجل الطالب غير موجود' });
        }

        await client.query('COMMIT'); 
        res.json({ message: 'تم الحذف بنجاح' });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(500).json({ message: 'خطأ داخلي في السيرفر' });
    } finally {
        client.release();
    }
});

// جلب الطلاب المقترحين بناءً على (الصف، الفرع، وعدم التسجيل المسبق)
app.get('/api/offerings/:ofrId/suggested-students', async (req, res) => {
    try {
        const { ofrId } = req.params;
        const offeringInfo = await pool.query(`
            SELECT c.crs_target_grades, c.crs_target_branches, c.crs_default_price, 
                   o.ofr_target_gender 
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            WHERE o.ofr_id = $1
        `, [ofrId]);

        if (offeringInfo.rows.length === 0) return res.json([]);

        let rawValue = offeringInfo.rows[0].ofr_target_gender;
        if (rawValue) rawValue = rawValue.toString().trim().toUpperCase();

        let requiredGender = 'ALL';
        if (rawValue === 'M' || rawValue === '2' || rawValue === 'ذكر') {
            requiredGender = 'M';
        } else if (rawValue === 'F' || rawValue === '3' || rawValue === 'أنثى') {
            requiredGender = 'F';
        } else if (rawValue === 'MIXED' || rawValue === '1' || rawValue === 'مختلط') {
            requiredGender = 'ALL';
        }

        const query = `
            SELECT 
                std_id, 
                concat_ws(' ', std_first_name, std_middle_name, std_last_name, std_family_name) as full_name, 
                std_code, 
                std_gender, 
                $4::float as default_price
            FROM my_schema.students_tb
            WHERE is_deleted = false
            -- التعديل هنا: نستخدم ANY مع string_to_array لضمان المطابقة الكاملة للصف
            AND std_grade = ANY(string_to_array(replace($1, ' ', ''), ','))
            
            -- وتعديل مماثل للفروع لزيادة الدقة
            AND ($2 = 'all' OR std_branch_track = ANY(string_to_array(replace($2, ' ', ''), ',')))
            
            AND ($3 = 'ALL' OR std_gender = $3)
            AND std_id NOT IN (
                SELECT std_id FROM my_schema.enrollments_tb WHERE ofr_id = $5
            )
            ORDER BY std_first_name ASC;
        `;

        const result = await pool.query(query, [
            offeringInfo.rows[0].crs_target_grades,    // مثل "12" أو "10,11,12"
            offeringInfo.rows[0].crs_target_branches,  // مثل "علمي" أو "علمي,أدبي"
            requiredGender, 
            offeringInfo.rows[0].crs_default_price, 
            ofrId
        ]);
        res.json(result.rows);
    } catch (err) { console.error(err); res.status(500).json([]); }
});

// 2. تسجيل طالب موجود في شعبة (مع إنشاء مطالبة مالية مستقلة)
app.post('/api/offerings/enroll-existing', async (req, res) => {
    // استقبال البيانات من الفرونت إند
    const { std_id, ofr_id, price, start_date } = req.body;

    const client = await pool.connect();

    try {
        await client.query('BEGIN'); // 1. بدء المعاملة

        // ---------------------------------------------------------
        // أولاً: إدراج الطالب في جدول التسجيل (enrollments_tb)
        // ---------------------------------------------------------
        const enrollQuery = `
            INSERT INTO my_schema.enrollments_tb 
            (std_id, ofr_id, enr_enrolled_on, enr_agreed_price, enr_status)
            VALUES ($1, $2, $3, $4, 'active') 
            RETURNING enr_id
        `;
        
        // الترتيب: $1=Student, $2=Offering, $3=Date, $4=Price
        const enrollRes = await client.query(enrollQuery, [std_id, ofr_id, start_date, price]);
        const newEnrId = enrollRes.rows[0].enr_id;

        // ---------------------------------------------------------
        // ثانياً: إنشاء المطالبة المالية (invoices_tb)
        // الحالة المستخدمة: 'pending' (بناءً على الـ Check Constraint)
        // ---------------------------------------------------------
        const invoiceQuery = `
            INSERT INTO my_schema.invoices_tb 
            (
                enr_id, 
                inv_total_amount, 
                inv_created_at, 
                inv_due_date, 
                inv_status
            )
            VALUES (
                $1, 
                $2, 
                $3::date,                      -- تحويل التاريخ لتفادي خطأ الأنواع
                ($3::date + INTERVAL '30 days'), -- الاستحقاق بعد 30 يوم
                'pending'                      -- ✅ الحالة الصحيحة
            )
        `;
        
        await client.query(invoiceQuery, [newEnrId, price, start_date]);

        await client.query('COMMIT'); // 3. اعتماد الحفظ
        
        res.status(201).json({ 
            message: 'تم تسجيل الطالب وإنشاء المطالبة المالية بنجاح',
            enr_id: newEnrId 
        });

    } catch (err) {
        await client.query('ROLLBACK'); // تراجع عند الخطأ
        console.error("Enrollment Error:", err);
        
        // معالجة الأخطاء الشائعة لرسائل أوضح
        if (err.code === '23505') {
            return res.status(409).json({ message: 'هذا الطالب مسجل بالفعل في هذا المساق' });
        }
        
        res.status(500).json({ message: 'حدث خطأ في السيرفر أثناء عملية التسجيل' });
    } finally {
        client.release();
    }
});

app.post('/api/offerings/enroll-bulk', async (req, res) => {
    const { std_ids, ofr_id, price, start_date } = req.body; // std_ids مصفوفة
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        for (const std_id of std_ids) {
            // 1. إدراج في التسجيل
            const enrollRes = await client.query(`
                INSERT INTO my_schema.enrollments_tb (std_id, ofr_id, enr_enrolled_on, enr_agreed_price, enr_status)
                VALUES ($1, $2, $3, $4, 'active') RETURNING enr_id
            `, [std_id, ofr_id, start_date, price]);

            const newEnrId = enrollRes.rows[0].enr_id;

            // 2. إنشاء المطالبة المالية
            await client.query(`
                INSERT INTO my_schema.invoices_tb (enr_id, inv_total_amount, inv_created_at, inv_due_date, inv_status)
                VALUES ($1, $2, $3::date, ($3::date + INTERVAL '30 days'), 'pending')
            `, [newEnrId, price, start_date]);
        }

        await client.query('COMMIT');
        res.status(201).json({ message: `تم تسجيل ${std_ids.length} طلاب بنجاح` });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ message: 'خطأ في التسجيل الجماعي' });
    } finally {
        client.release();
    }
});

// جلب تفاصيل شعبة معينة بالكامل (للتعديل)
app.get('/api/offerings/:ofrId/details', async (req, res) => {
    try {
        const { ofrId } = req.params;
        const offering = await pool.query(`
            SELECT ofr_id, crs_id, tch_id, rom_id, 
                   TO_CHAR(ofr_start_date, 'YYYY-MM-DD') as start_date
            FROM my_schema.offerings_tb WHERE ofr_id = $1
        `, [ofrId]);

        const schedules = await pool.query(`
            SELECT sch_day_of_week, 
                   TO_CHAR(sch_start_time, 'HH24:MI') as start_time,
                   TO_CHAR(sch_end_time, 'HH24:MI') as end_time,
                   ROUND(EXTRACT(EPOCH FROM (sch_end_time - sch_start_time)) / 60)::INTEGER as duration
            FROM my_schema.offering_schedules_tb WHERE ofr_id = $1
        `, [ofrId]);

        res.json({ info: offering.rows[0], schedules: schedules.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// 1. ميثود فحص التضارب (Check Conflict)
app.post('/api/offerings/check-conflict', async (req, res) => {
    try {
        const { offeringId, teacherId, roomId, days, startTime, endTime } = req.body;

        const conflictQuery = `
            SELECT c.crs_title, t.tch_first_name, r.rom_name, s.sch_day_of_week
            FROM my_schema.offering_schedules_tb s
            JOIN my_schema.offerings_tb o ON s.ofr_id = o.ofr_id
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON o.rom_id = r.rom_id
            WHERE o.ofr_status = 'active'
            AND s.sch_day_of_week = ANY($1)
            AND (s.sch_start_time < $3 AND s.sch_end_time > $2)
            AND (o.tch_id = $4 OR o.rom_id = $5)
            AND ($6::uuid IS NULL OR o.ofr_id != $6) -- استثناء الحصة الحالية
        `;

        const conflictRes = await pool.query(conflictQuery, [days, startTime, endTime, teacherId, roomId, offeringId || null]);

        if (conflictRes.rows.length > 0) {
            return res.status(409).json({ hasConflict: true, message: `تعارض مع مادة: ${conflictRes.rows[0].crs_title}` });
        }
        res.json({ hasConflict: false });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

// 2. ميثود التحديث (Update Offering) - تحل مشكلة الـ sch_end_time
app.put('/api/offerings/update', async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { offeringId, teacherId, roomId, schedules } = req.body;

        // 1. تحديث البيانات الأساسية
        await client.query(
            `UPDATE my_schema.offerings_tb SET tch_id = $1, rom_id = $2 WHERE ofr_id = $3`,
            [teacherId, roomId, offeringId]
        );

        // 2. مسح المواعيد القديمة
        await client.query(`DELETE FROM my_schema.offering_schedules_tb WHERE ofr_id = $1`, [offeringId]);

        // 3. إضافة المواعيد الجديدة (بدون عمود duration)
        for (const slot of schedules) {
            const insertSchedule = `
                INSERT INTO my_schema.offering_schedules_tb 
                (ofr_id, sch_day_of_week, sch_start_time, sch_end_time) -- شلنا الـ duration
                VALUES ($1, $2, $3, 
                        (CAST($3 AS TIME) + ($4 || ' minutes')::interval)) -- نحسب وقت النهاية ونخزنه
            `;
            // نمرر الـ duration كبارامتر رابع ($4) للحسبة فقط، ولا نخزنه في عمود
            await client.query(insertSchedule, [offeringId, slot.day, slot.startTime, slot.duration]);
        }

        await client.query('COMMIT');
        res.json({ success: true, message: "تم التحديث بنجاح" });
    } catch (err) {
        await client.query('ROLLBACK');
        console.error(err);
        res.status(400).json({ error: err.message });
    } finally { client.release(); }
});

app.get('/api/teachers/:tchId/monthly-hours', async (req, res) => {
    try {
        const { tchId } = req.params;
        const query = `
            SELECT SUM(EXTRACT(EPOCH FROM (s.sch_end_time - s.sch_start_time)) / 3600) * 4 as monthly_hours
            FROM my_schema.offering_schedules_tb s
            JOIN my_schema.offerings_tb o ON s.ofr_id = o.ofr_id
            WHERE o.tch_id = $1 AND o.ofr_status = 'active'
        `;
        const result = await pool.query(query, [tchId]);
        res.json({ monthlyHours: result.rows[0].monthly_hours || 0 });
    } catch (err) {
        res.status(500).json({ monthlyHours: 0 });
    }
});

// =================================اخر اشي 
// 1. جلب الإحصائيات العامة (دخل، مصروفات، ديون)
app.get('/api/finance/global-stats', async (req, res) => {
    try {
        const query = `
            SELECT 
                -- 1. إجمالي المقبوضات فعلياً (الدخل الحقيقي)
                COALESCE((SELECT SUM(pay_amount) FROM my_schema.payments_tb), 0) as income,
                
                -- 2. إجمالي المصاريف والرواتب
                COALESCE((SELECT SUM(exp_amount) FROM my_schema.expenses_tb), 0) as expenses,
                
                -- 3. ديون الطلاب (الحسبة الصح: مجموع البواقي الموجبة فقط)
                COALESCE((
                    SELECT SUM(debt_amount) FROM (
                        SELECT 
                            (i.inv_total_amount - COALESCE(SUM(p.pay_amount), 0)) as debt_amount
                        FROM my_schema.invoices_tb i
                        LEFT JOIN my_schema.payments_tb p ON i.inv_id = p.inv_id
                        WHERE i.inv_status != 'cancelled'
                        GROUP BY i.inv_id, i.inv_total_amount
                        HAVING (i.inv_total_amount - COALESCE(SUM(p.pay_amount), 0)) > 0
                    ) subquery
                ), 0) as student_debts
        `;
        
        const result = await pool.query(query);
        const stats = result.rows[0];

        // حساب صافي الربح (الدخل - المصاريف)
        const netProfit = parseFloat(stats.income) - parseFloat(stats.expenses);
        
        res.json({
            income: stats.income,
            expenses: stats.expenses,
            student_debts: stats.student_debts,
            net_profit: netProfit
        });

    } catch (err) {
        console.error("Global Stats Error:", err.message);
        res.status(500).json({ income: 0, expenses: 0, student_debts: 0, net_profit: 0 });
    }
});

// 2. جلب حسابات الطلاب (الاسم رباعي)
app.get('/api/finance/student-accounts', async (req, res) => {
    try {
        const query = `
            SELECT 
                i.inv_id, s.std_id, 
                TRIM(s.std_first_name || ' ' || s.std_middle_name || ' ' || s.std_last_name || ' ' || s.std_family_name) as std_name,
                c.crs_title, 
                i.inv_created_at, 
                i.inv_due_date, 
                en.enr_agreed_price, -- 👈 هذا هو العمود المفقود اللي لازم تجيبه
                i.inv_total_amount as total_due,
                COALESCE((SELECT SUM(pay_amount) FROM my_schema.payments_tb WHERE inv_id = i.inv_id), 0) as total_paid
            FROM my_schema.invoices_tb i
            JOIN my_schema.enrollments_tb en ON i.enr_id = en.enr_id
            JOIN my_schema.students_tb s ON en.std_id = s.std_id
            JOIN my_schema.offerings_tb o ON en.ofr_id = o.ofr_id
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            WHERE i.inv_status != 'cancelled'
            ORDER BY i.inv_created_at DESC;
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        console.error("Student Accounts Error:", err.message);
        res.status(500).json([]);
    }
});

// 3. جلب مستحقات المدرسين (الاسم رباعي + النسب من الاتفاقية)
app.get('/api/finance/teacher-settlements', async (req, res) => {
    try {
        const currentMonth = `${new Date().getMonth() + 1}-${new Date().getFullYear()}`;
        
        const query = `
            SELECT 
                t.tch_id, 
                TRIM(t.tch_first_name || ' ' || t.tch_last_name || ' ' || t.tch_family_name) as teacher_name,
                c.crs_title,
                COALESCE(o.ofr_price_override, c.crs_default_price, 0) as student_price, 
                o.ofr_id,
                o.ofr_status, 
                o.ofr_target_gender, -- رجعنا عمود الجنس
                (SELECT COUNT(*) FROM my_schema.enrollments_tb en_sub WHERE en_sub.ofr_id = o.ofr_id) as student_count,
                COALESCE(ta.agr_percentage, t.tch_agreed_percentage, 0) as tch_percentage,
                COALESCE((SELECT status FROM my_schema.teacher_dues_tb d 
                        WHERE d.tch_id = t.tch_id AND d.ofr_id = o.ofr_id 
                        AND d.month_year = $1 LIMIT 1), 'pending') as pay_status
            FROM my_schema.teachers_tb t
            JOIN my_schema.offerings_tb o ON t.tch_id = o.tch_id
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            LEFT JOIN my_schema.teacher_agreements_tb ta ON t.tch_id = ta.tch_id AND o.ofr_id = ta.ofr_id
            WHERE t.is_deleted = FALSE
            GROUP BY 
                t.tch_id, t.tch_first_name, t.tch_last_name, t.tch_family_name, 
                c.crs_title, c.crs_default_price, o.ofr_id, o.ofr_price_override, o.ofr_status, 
                o.ofr_target_gender, ta.agr_percentage, t.tch_agreed_percentage;
        `;

        const result = await pool.query(query, [currentMonth]);
        res.json(result.rows);
    } catch (err) {
        console.error("Database Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// 4. توليد مطالبات الشهر الجديد
app.post('/api/finance/generate-monthly-bulk', async (req, res) => {
    const { month, year } = req.body;
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. جلب الدورات مع النسبة الصحيحة (tch_agreed_percentage)
        const offerings = await client.query(`
            SELECT o.ofr_id, o.ofr_start_date, t.tch_id, 
                   COALESCE(t.tch_agreed_percentage, 0) as tch_percent
            FROM my_schema.offerings_tb o
            JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            WHERE o.ofr_status = 'active'
        `);

        let stats = { invoices: 0, teacherDues: 0 };

        for (let ofr of offerings.rows) {
            const startDay = new Date(ofr.ofr_start_date).getDate();
            const dueDate = new Date(year, month - 1, startDay);

            // 2. جلب الطلاب المسجلين
            const enrollments = await client.query(`
                SELECT enr_id, COALESCE(enr_agreed_price, 0) as price
                FROM my_schema.enrollments_tb 
                WHERE ofr_id = $1 AND enr_status = 'active'
            `, [ofr.ofr_id]);

            let totalOfrRevenue = 0;

            for (let enr of enrollments.rows) {
                // فحص التكرار
                const checkInv = await client.query(`
                    SELECT 1 FROM my_schema.invoices_tb 
                    WHERE enr_id = $1 
                    AND EXTRACT(MONTH FROM inv_due_date) = $2 
                    AND EXTRACT(YEAR FROM inv_due_date) = $3
                `, [enr.enr_id, month, year]);

                if (checkInv.rowCount === 0) {
                    await client.query(`
                        INSERT INTO my_schema.invoices_tb (enr_id, inv_total_amount, inv_due_date, inv_status)
                        VALUES ($1, $2, $3, 'pending')
                    `, [enr.enr_id, enr.price, dueDate]);
                    stats.invoices++;
                }
                totalOfrRevenue += Number(enr.price);
            }

            // 3. مستحق المدرس (باستخدام tch_percent المحلوب من tch_agreed_percentage)
            if (enrollments.rowCount > 0) {
                const teacherAmount = totalOfrRevenue * (Number(ofr.tch_percent) / 100);
                const monthYear = `${month.toString().padStart(2, '0')}-${year}`;

                const checkDue = await client.query(`
                    SELECT 1 FROM my_schema.teacher_dues_tb 
                    WHERE tch_id = $1 AND ofr_id = $2 AND month_year = $3
                `, [ofr.tch_id, ofr.ofr_id, monthYear]);

                if (checkDue.rowCount === 0) {
                    await client.query(`
                        INSERT INTO my_schema.teacher_dues_tb (tch_id, ofr_id, amount, due_date, month_year)
                        VALUES ($1, $2, $3, $4, $5)
                    `, [ofr.tch_id, ofr.ofr_id, teacherAmount, dueDate, monthYear]);
                    stats.teacherDues++;
                }
            }
        }

        await client.query('COMMIT');
        res.json({ success: true, message: `تم التوليد: ${stats.invoices} فاتورة و ${stats.teacherDues} مستحق مدرس.` });

    } catch (err) {
        await client.query('ROLLBACK');
        console.error("GEN ERROR:", err.message);
        res.status(500).json({ success: false, error: err.message });
    } finally {
        client.release();
    }
});

app.post('/api/finance/expenses', async (req, res) => {
    const { title, category, amount, date, notes } = req.body;
    try {
        await pool.query(`
            INSERT INTO my_schema.expenses_tb 
            (exp_title, exp_category, exp_amount, exp_date, exp_notes)
            VALUES ($1, $2, $3, $4, $5)
        `, [title, category, amount, date, notes]);
        
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 5. تسجيل عملية دفع (قبض)
app.post('/api/finance/pay', async (req, res) => {
    const { inv_id, amount, method, nextDueDate, receiptId, receiptImageBase64 } = req.body;
    
    // استخدمنا dbClient عشان ما نلخبط مع client تبع الواتساب
    const dbClient = await pool.connect(); 

    try {
        await dbClient.query('BEGIN');

        // 1. جلب بيانات الطالب
        const studentInfoQuery = `
            SELECT s.std_first_name, s.std_family_name, s.std_whatsapp_with_prefix 
            FROM my_schema.invoices_tb i
            JOIN my_schema.enrollments_tb e ON i.enr_id = e.enr_id
            JOIN my_schema.students_tb s ON e.std_id = s.std_id
            WHERE i.inv_id = $1
        `;
        const studentRes = await dbClient.query(studentInfoQuery, [inv_id]);
        const student = studentRes.rows[0];

        if (!student) throw new Error("Student data not found.");

        const studentName = `${student.std_first_name} ${student.std_family_name}`;
        const studentPhone = student.std_whatsapp_with_prefix;

        // 2. إدخال الدفعة وتحديث الفاتورة
        await dbClient.query(`
            INSERT INTO my_schema.payments_tb (inv_id, pay_amount, pay_method, pay_date, pay_receipt_code) 
            VALUES ($1, $2, $3, NOW(), $4)
        `, [inv_id, amount, method, receiptId]);

        const invUpdateRes = await dbClient.query(`
            UPDATE my_schema.invoices_tb 
            SET inv_due_date = $1,
                inv_status = CASE 
                    WHEN (inv_total_amount <= (SELECT SUM(pay_amount) FROM my_schema.payments_tb WHERE inv_id = $2)) THEN 'paid'
                    ELSE 'partially_paid'
                END
            WHERE inv_id = $2
            RETURNING inv_status
        `, [nextDueDate, inv_id]);
        
        const newStatus = invUpdateRes.rows[0].inv_status;

        // 3. حفظ الصورة وإرسال الواتساب
        if (receiptImageBase64 && studentPhone) {
            const desktopDir = path.join(os.homedir(), 'Desktop', 'دفعات المركز');
            const safeStudentName = studentName.trim().replace(/[\\/:*?"<>|]/g, '_');
            const studentDir = path.join(desktopDir, safeStudentName);
            
            if (!fs.existsSync(studentDir)) fs.mkdirSync(studentDir, { recursive: true });

            const fileName = `Receipt_${receiptId}_${Date.now()}.jpg`;
            const filePath = path.join(studentDir, fileName);

            // --- التصليح الجوهري هنا ---
            // أ. استخراج الـ MimeType الحقيقي (سواء jpeg أو png أو غيره)
            const mimeType = receiptImageBase64.match(/data:([^;]+);base64/)?.[1] || 'image/jpeg';
            
            // ب. تنظيف الـ Base64 تماماً من أي هيدر
            const pureBase64 = receiptImageBase64.replace(/^data:image\/\w+;base64,/, "");

            // ج. حفظ الملف محلياً
            fs.writeFileSync(filePath, pureBase64, 'base64');

            // د. إرسال الواتساب بحذر
            try {
                const cleanPhone = studentPhone.toString().replace(/^00|^[+]/, "");
                const chatId = `${cleanPhone}@c.us`;
                
                // نستخدم البيانات النظيفة (pureBase64) والنوع الصحيح (mimeType)
                const media = new MessageMedia(mimeType, pureBase64, fileName);
                
                const statusArabic = newStatus === 'paid' ? 'مدفوعة بالكامل ✅' : 'مدفوعة جزئياً ⏳';
                const captionText = 
                    `*وصل استلام دفعة* 🧾\n\n` +
                    `الطالب/ة: *${studentName}*\n` +
                    `تم استلام مبلغ: *${amount} شيكل*\n` +
                    `رقم السند: ${receiptId}\n` +
                    `الحالة: ${statusArabic}\n` +
                    `موعد الدفعة القادمة: *${nextDueDate || 'غير محدد'}*\n\n` +
                    `شكراً لكم. ✨`;

                // ملاحظة: تأكد أن اسم المتغير هو client (متغير الواتساب)
                await client.sendMessage(chatId, media, { caption: captionText });
                console.log(`[WHATSAPP] Sent successfully to: ${studentName}`);
            } catch (wsErr) {
                console.error('[WHATSAPP ERROR] Details:', wsErr.message);
            }
        }

        await dbClient.query('COMMIT');
        res.status(200).json({ success: true, message: "تم التسجيل بنجاح" });

    } catch (error) {
        await dbClient.query('ROLLBACK');
        console.error("❌ Error:", error.message);
        res.status(500).json({ success: false, error: error.message });
    } finally {
        dbClient.release();
    }
});

// 6. تسجيل مصروف (صادر)
app.post('/api/finance/expense', async (req, res) => {
    const { title, category, amount, note, user_id } = req.body;
    try {
        const query = `
            INSERT INTO my_schema.expenses_tb (exp_title, exp_category, exp_amount, exp_date, exp_notes, usr_id_recorded_by)
            VALUES ($1, $2, $3, CURRENT_DATE, $4, $5)
            RETURNING *;
        `;
        const result = await pool.query(query, [title, category, amount, note, user_id]);
        res.json({ success: true, expense: result.rows[0] });
    } catch (err) {
        console.error("Expense Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// 7. سجل الحركات الموحد
app.get('/api/finance/logs', async (req, res) => {
    try {
        const query = `
            SELECT created_at, description, type, amount FROM (
                -- 1. دفعات الطلاب
                SELECT pay_date as created_at, 'دفع رسوم طالب' as description, 'in' as type, pay_amount as amount 
                FROM my_schema.payments_tb
                UNION ALL
                -- 2. المصاريف العامة
                SELECT exp_date as created_at, exp_title as description, 'out' as type, exp_amount as amount 
                FROM my_schema.expenses_tb
                UNION ALL
                -- 3. رواتب المعلمين
                SELECT p.payout_date as created_at, 
                       'صرف راتب: ' || t.tch_first_name || ' ' || t.tch_last_name as description, 
                       'out' as type, p.payout_amount as amount 
                FROM my_schema.teacher_payouts_tb p
                JOIN my_schema.teachers_tb t ON p.tch_id = t.tch_id
            ) combined_logs
            ORDER BY created_at DESC LIMIT 50;
        `;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) { res.status(500).json([]); }
});

// 8. كشف حساب طالب
app.get('/api/finance/statement/:std_id', async (req, res) => {
    try {
        const query = `
            SELECT 
                p.pay_date as created_at, 
                'دفعة مالية - ' || c.crs_title as description, 
                p.pay_amount as amount
            FROM my_schema.payments_tb p
            JOIN my_schema.invoices_tb i ON p.inv_id = i.inv_id
            JOIN my_schema.enrollments_tb en ON i.enr_id = en.enr_id
            JOIN my_schema.offerings_tb o ON en.ofr_id = o.ofr_id
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            WHERE en.std_id = $1
            ORDER BY p.pay_date DESC;
        `;
        const result = await pool.query(query, [req.params.std_id]);
        res.json(result.rows);
    } catch (err) {
        console.error("Statement Error:", err.message);
        res.status(500).json([]);
    }
});

app.post('/api/finance/pay-teacher', async (req, res) => {
    // 1. استخدام اسم dbClient للتمييز عن واتساب
    const dbClient = await pool.connect(); 
    
    try {
        const { 
            teacher_id, 
            teacher_name, 
            course_title, 
            total_amount, 
            cash_amount, 
            bank_amount, 
            sender_acc, 
            receiver_acc, 
            payer_name, 
            month_year, 
            group_type, 
            student_count, 
            percentage,
            receiptImageBase64 
        } = req.body;

        await dbClient.query('BEGIN');

        // 2. جلب رقم هاتف الأستاذ
        const teacherPhoneQuery = await dbClient.query(
            `SELECT tch_phone_secondary FROM my_schema.teachers_tb WHERE tch_id = $1`, 
            [teacher_id]
        );
        const teacherPhone = teacherPhoneQuery.rows[0]?.tch_phone_secondary;

        // 3. منع الصرف المكرر
        const checkSql = `SELECT id FROM my_schema.financial_logs 
                          WHERE teacher_id = $1 AND course_title = $2 AND month_paid = $3`;
        const checkRes = await dbClient.query(checkSql, [teacher_id, course_title, month_year]);

        if (checkRes.rows.length > 0) {
            await dbClient.query('ROLLBACK');
            return res.status(400).json({ success: false, message: "هذا الراتب تم صرفه مسبقاً لهذا الشهر!" });
        }

        // 4. إدخال السجل المالي
        const insertLogSql = `
            INSERT INTO my_schema.financial_logs 
            (title, amount, type, category, teacher_id, course_title, cash_amount, bank_amount, sender_acc, receiver_acc, payer_name, month_paid, notes) 
            VALUES ($1, $2, 'out', 'رواتب', $3, $4, $5, $6, $7, $8, $9, $10, $11)
        `;
        const notes = `الطلاب: ${student_count}, المجموعة: ${group_type}, النسبة: ${percentage}%`;
        await dbClient.query(insertLogSql, [
            `صرف راتب: ${teacher_name}`, total_amount, teacher_id, course_title, 
            cash_amount, bank_amount, sender_acc, receiver_acc, payer_name, month_year, notes
        ]);

        // 5. تحديث حالة المستحقات
        await dbClient.query(`UPDATE my_schema.teacher_dues_tb SET status = 'paid' 
                            WHERE tch_id = $1 AND month_year = $2`, [teacher_id, month_year]);

        // 6. التعامل مع الصورة والواتساب
        if (receiptImageBase64 && teacherPhone) {
            const desktopDir = path.join(os.homedir(), 'Desktop', 'رواتب المعلمين');
            const safeTeacherName = teacher_name.trim().replace(/[\\/:*?"<>|]/g, '_');
            const teacherDir = path.join(desktopDir, safeTeacherName);
            
            if (!fs.existsSync(teacherDir)) fs.mkdirSync(teacherDir, { recursive: true });

            const fileName = `Salary_${Date.now()}.png`;
            const filePath = path.join(teacherDir, fileName);
            const base64Data = receiptImageBase64.replace(/^data:image\/\w+;base64,/, "");
            
            fs.writeFileSync(filePath, base64Data, 'base64');

            // إرسال الواتساب - تأكد أن اسم المتغير هنا هو نفس اللي عرفته فوق (غالباً client)
            try {
                const cleanPhone = teacherPhone.toString().replace(/^00|^[+]/, "");
                const chatId = `${cleanPhone}@c.us`;
                const media = new MessageMedia('image/png', base64Data, fileName);
                
                const captionText = 
                    `*إشعار صرف مستحقات مالية* 🧾\n\n` +
                    `الأستاذ الفاضل: *${teacher_name}*\n` +
                    `الدورة: ${course_title}\n` +
                    `عن شهر: ${month_year}\n\n` +
                    `المبلغ الإجمالي: *${total_amount} شيكل*\n` +
                    `كاش: ${cash_amount || 0} | بنك: ${bank_amount || 0}\n` +
                    `--------------------------\n` +
                    `_تمت العملية بواسطة: ${payer_name}_ \n\n` +
                    `مع تحيات إدارة المركز. ✨`;

                // ملاحظة: استبدل "client" باسم متغير الواتساب عندك في الملف
                await client.sendMessage(chatId, media, { caption: captionText });
                console.log(`[WHATSAPP] Sent to: ${teacher_name}`);
            } catch (wsErr) {
                console.error('[WHATSAPP ERROR] Failed:', wsErr.message);
            }
        }

        await dbClient.query('COMMIT');
        res.json({ success: true, message: 'تمت العملية بنجاح' });

    } catch (err) {
        await dbClient.query('ROLLBACK');
        console.error('CRITICAL ERROR:', err);
        res.status(500).json({ success: false, message: 'فشل في السيرفر' });
    } finally {
        dbClient.release();
    }
});

app.get('/api/finance/courses-performance', async (req, res) => {
    try {
        const query = `
            SELECT 
                o.ofr_id,
                c.crs_title as course_title,
                r.rom_name as course_room,
                -- تجميع أوقات الحصص في نص واحد
                (SELECT STRING_AGG(sch_day_of_week || ' (' || sch_start_time || ')', ' | ') 
                 FROM my_schema.offering_schedules_tb 
                 WHERE ofr_id = o.ofr_id) as course_time,
                COUNT(e.enr_id) as student_count,
                COALESCE(SUM(e.enr_agreed_price), 0) as expected_total,
                -- حساب المبالغ المدفوعة فعلياً من خلال جدول المدفوعات والفواتير
                COALESCE((
                    SELECT SUM(p.pay_amount)
                    FROM my_schema.payments_tb p
                    JOIN my_schema.invoices_tb i ON p.inv_id = i.inv_id
                    WHERE i.enr_id IN (SELECT enr_id FROM my_schema.enrollments_tb WHERE ofr_id = o.ofr_id)
                ), 0) as collected_total
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            LEFT JOIN my_schema.rooms_tb r ON o.rom_id = r.rom_id
            LEFT JOIN my_schema.enrollments_tb e ON o.ofr_id = e.ofr_id
            GROUP BY o.ofr_id, c.crs_title, r.rom_name
        `;
        const result = await pool.query(query);

        // إضافة حساب النسبة مئوياً في الـ Nodejs للتسهيل
        const formattedData = result.rows.map(row => {
            const expected = parseFloat(row.expected_total);
            const collected = parseFloat(row.collected_total);
            const percentage = expected > 0 ? Math.round((collected / expected) * 100) : 0;
            return { ...row, collection_percentage: percentage };
        });

        res.json(formattedData);
    } catch (err) {
        console.error("Performance Error:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// مسار جلب الطلاب المديونين في عرض (Offering) معين
app.get('/api/finance/course-debtors/:ofrId', async (req, res) => {
    try {
        const query = `
            SELECT 
                -- تجميع الاسم الرباعي مع معالجة القيم الفارغة
                TRIM(
                    COALESCE(s.std_first_name, '') || ' ' || 
                    COALESCE(s.std_middle_name, '') || ' ' || 
                    COALESCE(s.std_last_name, '') || ' ' || 
                    COALESCE(s.std_family_name, '')
                ) as std_name,
                e.enr_agreed_price as total,
                COALESCE(SUM(p.pay_amount), 0) as paid,
                (e.enr_agreed_price - COALESCE(SUM(p.pay_amount), 0)) as remaining
            FROM my_schema.enrollments_tb e
            JOIN my_schema.students_tb s ON e.std_id = s.std_id
            LEFT JOIN my_schema.invoices_tb i ON e.enr_id = i.enr_id
            LEFT JOIN my_schema.payments_tb p ON i.inv_id = p.inv_id
            WHERE e.ofr_id = $1
            GROUP BY s.std_id, s.std_first_name, s.std_middle_name, s.std_last_name, s.std_family_name, e.enr_agreed_price
            HAVING (e.enr_agreed_price - COALESCE(SUM(p.pay_amount), 0)) > 0
        `;
        const result = await pool.query(query, [req.params.ofrId]);
        res.json(result.rows);
    } catch (err) {
        console.error("خطأ في جلب المديونين:", err.message);
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/users', async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT usr_id, usr_username, usr_password_hash as password, usr_role, usr_is_active 
            FROM my_schema.users_tb ORDER BY usr_id DESC
        `);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

app.post('/api/users/add', async (req, res) => {
    try {
        const { username, pass, role } = req.body;
        const query = `INSERT INTO my_schema.users_tb (usr_username, usr_password_hash, usr_role, usr_is_active) 
                       VALUES ($1, $2, $3, true) RETURNING *`;
        const result = await pool.query(query, [username, pass, role]);
        res.json(result.rows[0]);
    } catch (err) { res.status(400).json({ error: "خطأ في البيانات أو اسم مكرر" }); }
});

app.put('/api/users/update', protect, async (req, res) => {
    // 1. الأمان: تأكد أن الذي ينفذ الطلب هو أدمن حصراً
    if (req.session.user.role !== 'admin') {
        return res.status(403).json({ message: "عذراً، هذه الصلاحية للأدمن فقط" });
    }

    try {
        const { userId, username, role, status, password } = req.body;

        // 2. منطق كلمة السر: 
        // إذا كان الأدمن لم يكتب كلمة سر جديدة، لا نريد مسح القديمة ببيانات فارغة
        let query;
        let params;

        if (password && password.trim() !== "") {
            // تحديث كل شيء بما في ذلك كلمة السر
            query = `UPDATE my_schema.users_tb 
                     SET usr_username=$1, usr_role=$2, usr_is_active=$3, usr_password_hash=$4 
                     WHERE usr_id=$5`;
            params = [username, role, status, password, userId];
        } else {
            // تحديث البيانات بدون لمس كلمة السر القديمة
            query = `UPDATE my_schema.users_tb 
                     SET usr_username=$1, usr_role=$2, usr_is_active=$3 
                     WHERE usr_id=$4`;
            params = [username, role, status, userId];
        }

        const result = await pool.query(query, params);

        if (result.rowCount > 0) {
            res.json({ success: true, message: "تم تحديث بيانات المستخدم بنجاح" });
        } else {
            res.status(404).json({ message: "المستخدم غير موجود" });
        }

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "خطأ في السيرفر أثناء التحديث" });
    }
});

app.delete('/api/users/:id', async (req, res) => {
    try {
        const { id } = req.params;       
        const result = await pool.query('DELETE FROM my_schema.users_tb WHERE usr_id = $1', [id]);
        
        if (result.rowCount === 0) {
            return res.status(404).json({ error: "المستخدم غير موجود" });
        }
        
        res.json({ success: true, message: "تم الحذف بنجاح" });
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ error: "خطأ في السيرفر أثناء الحذف" });
    }
});

// 1. تقرير إشغال القاعات الأسبوعي (المخطط العام)
app.get('/api/reports/weekly', async (req, res) => {
    try {
        const query = `
            SELECT 
                TRIM(sch.sch_day_of_week) AS session_day,
                sch.sch_start_time::text AS session_start_time,
                sch.sch_end_time::text AS session_end_time,
                c.crs_title AS course_name,
                ofr.ofr_target_gender AS gender_type,
                (t.tch_first_name || ' ' || t.tch_family_name) AS teacher_name,
                r.rom_name AS room_name
            FROM my_schema.offering_schedules_tb sch
            JOIN my_schema.offerings_tb ofr ON sch.ofr_id = ofr.ofr_id
            JOIN my_schema.courses_tb c ON ofr.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON ofr.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON ofr.rom_id = r.rom_id
            WHERE 
                ofr.ofr_status = 'active'             -- جلب النشط فقط
            ORDER BY room_name, sch.sch_start_time`;
        
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. تقرير جداول المدرسين (الكروت الفردية)
app.get('/api/reports/teachers-schedules', async (req, res) => {
    try {
        const query = `
            SELECT 
                (t.tch_first_name || ' ' || t.tch_middle_name || ' ' || t.tch_last_name || '  ' || t.tch_family_name) AS teacher_full_name,
                TRIM(sch.sch_day_of_week) AS session_day,
                sch.sch_start_time::text AS start_time,
                sch.sch_end_time::text AS end_time,
                c.crs_title AS course_name,
                r.rom_name AS room_name,
                ofr.ofr_target_gender AS gender
            FROM my_schema.teachers_tb t
            JOIN my_schema.offerings_tb ofr ON t.tch_id = ofr.tch_id
            JOIN my_schema.offering_schedules_tb sch ON ofr.ofr_id = sch.ofr_id
            JOIN my_schema.courses_tb c ON ofr.crs_id = c.crs_id
            JOIN my_schema.rooms_tb r ON ofr.rom_id = r.rom_id
            WHERE 
                t.is_deleted = FALSE 
                AND ofr.ofr_status = 'active'          -- فقط المواد النشطة
            ORDER BY teacher_full_name, 
                     CASE TRIM(sch.sch_day_of_week) 
                        WHEN 'السبت' THEN 1 WHEN 'الأحد' THEN 2 WHEN 'الاثنين' THEN 3 
                        WHEN 'الثلاثاء' THEN 4 WHEN 'الأربعاء' THEN 5 WHEN 'الخميس' THEN 6 
                        WHEN 'الجمعة' THEN 7
                     END, sch_start_time`;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. تقرير جداول الطلاب (الكروت الفردية)
app.get('/api/reports/students-schedules', async (req, res) => {
    try {
        const query = `
            SELECT 
                (s.std_first_name || ' ' || COALESCE(s.std_middle_name, '') || ' ' || s.std_family_name) AS student_full_name,
                TRIM(sch.sch_day_of_week) AS session_day,
                sch.sch_start_time::text AS start_time,
                sch.sch_end_time::text AS end_time,
                c.crs_title AS course_name,
                r.rom_name AS room_name,
                (t.tch_first_name || ' ' || t.tch_family_name) AS teacher_full_name
            FROM my_schema.students_tb s
            JOIN my_schema.enrollments_tb e ON s.std_id = e.std_id
            JOIN my_schema.offerings_tb ofr ON e.ofr_id = ofr.ofr_id
            JOIN my_schema.offering_schedules_tb sch ON ofr.ofr_id = sch.ofr_id
            JOIN my_schema.courses_tb c ON ofr.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON ofr.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON ofr.rom_id = r.rom_id
            WHERE 
                e.enr_status = 'active'               -- الطالب مسجل ونشط
                AND ofr.ofr_status = 'active'         -- الدورة جارية ونشطة
            ORDER BY student_full_name, 
                     CASE TRIM(sch.sch_day_of_week)
                        WHEN 'السبت' THEN 1 WHEN 'الأحد' THEN 2 WHEN 'الاثنين' THEN 3 
                        WHEN 'الثلاثاء' THEN 4 WHEN 'الأربعاء' THEN 5 WHEN 'الخميس' THEN 6 
                        WHEN 'الجمعة' THEN 7
                     END, sch_start_time`;
        
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/reports/attendance-data/:ofr_id', async (req, res) => {
    try {
        const { ofr_id } = req.params;

        const courseQuery = `
            SELECT 
                c.crs_title AS course_name,
                (TRIM(t.tch_first_name) || ' ' || COALESCE(TRIM(t.tch_middle_name), '') || ' ' || TRIM(t.tch_family_name)) AS teacher_name,
                t.tch_phone_primary AS teacher_phone,
                r.rom_name AS room,
                STRING_AGG(DISTINCT TRIM(sch.sch_day_of_week), ' - ') AS days,
                (MIN(sch.sch_start_time)::text || ' - ' || MAX(sch.sch_end_time)::text) AS time
            FROM my_schema.offerings_tb ofr
            JOIN my_schema.courses_tb c ON ofr.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON ofr.tch_id = t.tch_id
            JOIN my_schema.rooms_tb r ON ofr.rom_id = r.rom_id
            LEFT JOIN my_schema.offering_schedules_tb sch ON ofr.ofr_id = sch.ofr_id
            WHERE 
                ofr.ofr_id = $1 
                AND ofr.ofr_status = 'active' -- جلب البيانات فقط إذا كانت المادة نشطة
            GROUP BY c.crs_title, t.tch_first_name, t.tch_middle_name, t.tch_last_name, t.tch_family_name, t.tch_phone_primary, r.rom_name`;

        const studentsQuery = `
            SELECT 
                (s.std_first_name || ' ' || COALESCE(s.std_middle_name,'') || ' ' || s.std_family_name) AS student_full_name,
                s.std_phone_primary AS phone
            FROM my_schema.enrollments_tb e
            JOIN my_schema.students_tb s ON e.std_id = s.std_id
            WHERE e.ofr_id = $1 AND e.enr_status = 'active'
            ORDER BY student_full_name ASC`;

        const courseResult = await pool.query(courseQuery, [ofr_id]);
        
        if (courseResult.rows.length === 0) {
            return res.status(404).json({ error: "المادة منتهية أو غير موجودة" });
        }

        const studentsResult = await pool.query(studentsQuery, [ofr_id]);

        res.json({
            courseInfo: courseResult.rows[0],
            students: studentsResult.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/courses-list', async (req, res) => {
    try {
        const query = `
            SELECT 
                ofr.ofr_id AS id, 
                (c.crs_title || ' - ' || t.tch_first_name || ' ' || t.tch_family_name) AS course_name
            FROM my_schema.offerings_tb ofr
            JOIN my_schema.courses_tb c ON ofr.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON ofr.tch_id = t.tch_id
            WHERE ofr.ofr_status = 'active'
            ORDER BY c.crs_title`;
        const result = await pool.query(query);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});


const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');


// 1. إعداد الواتساب
const client = new Client({
    authStrategy: new LocalAuth(), // حفظ الجلسة
    puppeteer: { 
        headless: false, // يشتغل في الخلفية بدون ما يفتح متصفح قدامك
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--single-process', // ممكن يساعد في تخفيف الحمل
            '--disable-gpu'
        ]
    }
});
const sleep = (ms) => new Promise(res => setTimeout(res, ms));

// 2. إظهار QR في التيرمنال
client.on('qr', (qr) => {
    console.log('--- امسح الكود التالي لتفعيل التبويب الثالث ---');
    qrcode.generate(qr, { small: true });
});

// 3. لما يشتغل الواتساب
client.on('ready', () => {
    console.log('✅ الواتساب جاهز الآن!');
});

// 4. نقطة الربط (API) التي سيناديها التبويب الثالث
app.post('/send-msg', async (req, res) => {
    const { number, message } = req.body;
    try {
        const formattedNumber = number.includes('@c.us') ? number : `${number}@c.us`;
        await client.sendMessage(formattedNumber, message);
        res.send({ status: 'success', info: 'تم الإرسال!' });
    } catch (err) {
        res.status(500).send({ status: 'error', info: err.message });
    }
});

// 5. تشغيل السيرفر والواتساب
client.initialize();

app.post('/send-students-bulk', async (req, res) => {
    const { messageTemplate } = req.body;

    try {
        console.log("------------------------------------------------");
        console.log("[SECURITY] Starting PROTECTED broadcast process...");
        
        const result = await pool.query(
            'SELECT std_first_name, std_middle_name, std_last_name, std_family_name, std_whatsapp_with_prefix FROM students_tb'
        );
        
        const rows = result.rows;
        const totalStudents = rows.length;
        console.log(`[DATABASE] Found ${totalStudents} students.`);

        let sentCount = 0;

        for (const student of rows) {
            sentCount++;

            // 1. Constructing Full Name
            const fullName = `${student.std_first_name || ''} ${student.std_middle_name || ''} ${student.std_last_name || ''} ${student.std_family_name || ''}`.replace(/\s+/g, ' ').trim();
            
            // 2. Phone Cleaning
            let rawPhone = student.std_whatsapp_with_prefix ? student.std_whatsapp_with_prefix.toString().trim() : "";
            if (!rawPhone) {
                console.log(`[SKIP] Student ${fullName} - No Phone.`);
                continue;
            }
            let cleanPhone = rawPhone.replace(/^00|^[+]/, "");
            const chatId = `${cleanPhone}@c.us`;

            // 3. Message Randomization (Layer 1 Protection)
            // نضيق كود عشوائي صغير جداً في نهاية الرسالة لمنع تطابق الـ Hash
            const randomID = Math.random().toString(36).substring(7);
            const finalMessage = `عزيزي الطالب: ${fullName}\n\n${messageTemplate}\n\n_Ref: ${randomID}_`;

            try {
                await client.sendMessage(chatId, finalMessage);
                console.log(`[SENT] (${sentCount}/${totalStudents}) -> ${fullName}`);
            } catch (err) {
                console.log(`[FAILED] Student: ${fullName} | Error: ${err.message}`);
            }

            // --- ANTI-BAN LOGIC (Layer 2 & 3 Protection) ---

            // Check if we need a LONG BREAK (after every 15 messages)
            if (sentCount % 15 === 0 && sentCount < totalStudents) {
                const longWaitMinutes = 3; // استراحة لمدة دقيقتين
                console.log(`[PROTECTION] Batch reached! Taking a long break for ${longWaitMinutes} minutes... ☕`);
                
                await new Promise(resolve => setTimeout(resolve, longWaitMinutes * 60 * 1000));
                
                console.log(`[PROTECTION] Break finished. Resuming next batch...`);
            } else if (sentCount < totalStudents) {
                // Individual Random Delay (8 to 15 seconds)
                const individualWait = Math.floor(Math.random() * (15000 - 8000 + 1)) + 8000;
                console.log(`[WAIT] Human-like delay: ${individualWait/1000}s...`);
                await new Promise(resolve => setTimeout(resolve, individualWait));
            }
        }

        console.log("[COMPLETED] All student messages processed safely.");
        console.log("------------------------------------------------");
        res.json({ success: true, message: `Successfully processed ${sentCount} students.` });

    } catch (error) {
        console.error("[SERVER ERROR]:", error.message);
        res.status(500).json({ success: false, message: "Server error: " + error.message });
    }
});

app.post('/send-teachers-bulk', async (req, res) => {
    const { messageTemplate } = req.body;

    if (!messageTemplate) {
        return res.status(400).json({ success: false, message: "Message content is required." });
    }

    try {
        console.log("------------------------------------------------");
        console.log("[SECURITY] Starting PROTECTED Broadcast for TEACHERS...");

        const query = `
            SELECT tch_first_name, tch_middle_name, tch_last_name, tch_family_name, tch_phone_secondary 
            FROM teachers_tb
        `;
        
        const result = await pool.query(query);
        const teachers = result.rows;
        const totalTeachers = teachers.length;

        console.log(`[DATABASE] Found ${totalTeachers} teachers.`);

        let sentCount = 0;

        for (const teacher of teachers) {
            sentCount++;

            // 1. Full Name Construction
            const fullName = `${teacher.tch_first_name || ''} ${teacher.tch_middle_name || ''} ${teacher.tch_last_name || ''} ${teacher.tch_family_name || ''}`
                .replace(/\s+/g, ' ')
                .trim();
            
            // 2. Phone Cleaning
            let rawPhone = teacher.tch_phone_secondary ? teacher.tch_phone_secondary.toString().trim() : "";
            if (!rawPhone) {
                console.log(`[SKIP] (${sentCount}/${totalTeachers}) No phone for: ${fullName}`);
                continue;
            }

            let cleanPhone = rawPhone.replace(/^00|^[+]/, "");
            const chatId = `${cleanPhone}@c.us`;

            // 3. Message Randomization (Layer 1: Unique Hash)
            const randomID = Math.random().toString(36).substring(7);
            const finalMessage = `الأستاذ الفاضل: ${fullName}\n\n${messageTemplate}\n\n_ID: ${randomID}_`;

            try {
                await client.sendMessage(chatId, finalMessage);
                console.log(`[SUCCESS] (${sentCount}/${totalTeachers}) Sent to: ${fullName}`);
            } catch (err) {
                console.error(`[FAILED] Student: ${fullName} | Error: ${err.message}`);
            }

            // --- ANTI-BAN LOGIC ---

            // Check if we need a LONG BREAK (Layer 2: Batching every 15 messages)
            if (sentCount % 15 === 0 && sentCount < totalTeachers) {
                const breakTime = 2 * 60 * 1000; // 2 Minutes Break
                console.log(`[PROTECTION] Batch limit reached. Sleeping for 2 minutes to mimic human behavior... ☕`);
                await new Promise(resolve => setTimeout(resolve, breakTime));
                console.log(`[PROTECTION] Resuming teacher broadcast...`);
            } 
            // Individual Delay (Layer 3: Random 8-15 seconds)
            else if (sentCount < totalTeachers) {
                const waitTime = Math.floor(Math.random() * (15000 - 8000 + 1)) + 8000;
                console.log(`[WAIT] Random cooldown: ${waitTime / 1000}s...`);
                await new Promise(resolve => setTimeout(resolve, waitTime));
            }
        }

        console.log("[COMPLETED] Teacher broadcast finished safely.");
        console.log("------------------------------------------------");

        res.json({ 
            success: true, 
            message: `Safe broadcast completed. Total processed: ${sentCount}` 
        });

    } catch (error) {
        console.error("[CRITICAL ERROR]:", error.message);
        res.status(500).json({ success: false, message: "Server error: " + error.message });
    }
});

// 1. جلب قائمة "العروض المتاحة" (المادة + المدرس)
app.get('/get-offerings', async (req, res) => {
    try {
        console.log("[DATABASE] Fetching offerings with teacher details...");
        const query = `
            SELECT 
                o.ofr_id, 
                c.crs_title, 
                t.tch_first_name, 
                t.tch_family_name 
            FROM my_schema.offerings_tb o
            JOIN my_schema.courses_tb c ON o.crs_id = c.crs_id
            JOIN my_schema.teachers_tb t ON o.tch_id = t.tch_id
            WHERE o.ofr_status = 'active';
        `;
        const result = await pool.query(query);
        console.log(`[SUCCESS] Found ${result.rows.length} active offerings.`);
        res.json(result.rows);
    } catch (error) {
        console.error("[FETCH ERROR]:", error.message);
        res.status(500).json({ success: false, message: "Failed to load offerings" });
    }
});

// 2. إرسال الرسائل لطلاب "عرض" معين (Course Offering)
app.post('/send-to-offering', async (req, res) => {
    const { offeringId, messageTemplate } = req.body;

    if (!offeringId || !messageTemplate) {
        return res.status(400).json({ success: false, message: "Missing required data (Offering ID or Message)." });
    }

    try {
        console.log("------------------------------------------------");
        console.log(`[SECURITY] Initiating Protected Offering Broadcast: ${offeringId}`);

        // 1. Fetching students enrolled in this specific offering (Active only)
        const query = `
            SELECT 
                s.std_first_name, 
                s.std_middle_name, 
                s.std_last_name, 
                s.std_family_name, 
                s.std_whatsapp_with_prefix 
            FROM my_schema.students_tb s
            JOIN my_schema.enrollments_tb e ON s.std_id = e.std_id
            WHERE e.ofr_id = $1 AND e.enr_status = 'active';
        `;
        
        const result = await pool.query(query, [offeringId]);
        const students = result.rows;
        const total = students.length;

        console.log(`[DATABASE] Found ${total} active students for this offering.`);

        let sentCount = 0;

        for (const std of students) {
            sentCount++;

            // 2. Name Construction & Phone Cleaning
            const fullName = `${std.std_first_name || ''} ${std.std_middle_name || ''} ${std.std_last_name || ''} ${std.std_family_name || ''}`.replace(/\s+/g, ' ').trim();
            let rawPhone = std.std_whatsapp_with_prefix ? std.std_whatsapp_with_prefix.toString().trim() : "";
            
            if (!rawPhone) {
                console.log(`[SKIP] (${sentCount}/${total}) No phone for: ${fullName}`);
                continue;
            }

            let cleanPhone = rawPhone.replace(/^00|^[+]/, "");
            const chatId = `${cleanPhone}@c.us`;

            // 3. Layer 1 Protection: Unique Message Fingerprint
            const uniqueID = Math.random().toString(36).substring(7);
            const finalMessage = `عزيزي الطالب: ${fullName}\n\n${messageTemplate}\n\n_Ref: ${uniqueID}_`;

            try {
                await client.sendMessage(chatId, finalMessage);
                console.log(`[SUCCESS] (${sentCount}/${total}) Message sent to: ${fullName}`);
            } catch (err) {
                console.error(`[FAILED] (${sentCount}/${total}) Error for ${fullName}: ${err.message}`);
            }

            // --- ANTI-BAN PROTECTED TIMING ---

            if (sentCount < total) {
                // Layer 2: Batching (Every 15 messages, wait 2 minutes)
                if (sentCount % 15 === 0) {
                    const breakDuration = 2 * 60 * 1000; 
                    console.log(`[PROTECTION] Batch reached! Taking a 2-minute "Coffee Break"... ☕`);
                    await new Promise(r => setTimeout(r, breakDuration));
                    console.log(`[PROTECTION] Resuming next batch for offering students.`);
                } 
                // Layer 3: Dynamic Individual Delay (8 - 16 seconds)
                else {
                    const individualWait = Math.floor(Math.random() * (16000 - 8000 + 1)) + 8000;
                    console.log(`[WAIT] Human-like delay: ${individualWait / 1000}s...`);
                    await new Promise(r => setTimeout(r, individualWait));
                }
            }
        }

        console.log("[COMPLETED] Offering broadcast process finished safely.");
        console.log("------------------------------------------------");

        res.json({ success: true, message: `Successfully processed ${sentCount} messages.` });

    } catch (error) {
        console.error("[CRITICAL ERROR]:", error.message);
        res.status(500).json({ success: false, message: "Internal Server Error: " + error.message });
    }
});

// =================== 8. تشغيل السيرفر ===================
app.listen(port, () => {
    console.log(`-----------------------------------------`);
    console.log(`Server is running on: ${url}`);

    // الأمر اللي بيفتح المتصفح تلقائياً حسب نظام التشغيل (ويندوز، ماك، لينكس)
    const start = (process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open');
    exec(`${start} ${url}`);
});

