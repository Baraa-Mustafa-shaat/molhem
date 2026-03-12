// =================== تعريف متغير المودال في النطاق العام ===================
const API_URL = 'http://localhost:3000/api';
let paymentModal;

// =================== تشغيل عند تحميل الصفحة ===================
document.addEventListener('DOMContentLoaded', () => {
    // 1. تجهيز المودال
    const modalElement = document.getElementById('payModal');
    if (modalElement) paymentModal = new bootstrap.Modal(modalElement);

    // 2. تفعيل القائمة الجانبية
    const sidebarToggle = document.getElementById('sidebarToggle');
    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', () => {
            const sidebar = document.getElementById('sidebar');
            if (sidebar) sidebar.classList.toggle('active');
        });
    }

    // 3. عرض التاريخ الحالي
    const dateDisplay = document.getElementById('currentDateDisplay');
    if (dateDisplay) dateDisplay.innerText = new Date().toLocaleDateString('ar-EG');

    // 5. تحميل البيانات
    loadDashboardData();

    // --- الجزء الخاص بفتح الجداول وعرضها فاضية ---

    // ضغطة كرت الطلاب
    document.getElementById('studentsTodayCard')?.addEventListener('click', () => {
        const tbody = document.getElementById('todayStudentsTableBody');
        const students = dashboardData?.details?.todayStudents || [];
        tbody.innerHTML = ''; 

        if (students.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">لا يوجد طلاب مسجلين لهذا اليوم</td></tr>';
        } else {
            students.forEach(std => {
                tbody.innerHTML += `
                    <tr>
                        <td><strong>${std.student_name}</strong></td>
                        <td>${std.course_name}</td>
                        <td><span class="badge bg-info">${std.room_name}</span></td>
                        <td>${std.sch_start_time}</td>
                        <td>${std.phone}</td>
                    </tr>`;
            });
        }
        new bootstrap.Modal(document.getElementById('todayStudentsModal')).show();
    });

    // ضغطة كرت الحصص (دورات نشطة)
    document.getElementById('coursesTodayCard')?.addEventListener('click', () => {
        const tbody = document.getElementById('todayClassesTableBody');
        const classes = dashboardData?.details?.todayClasses || [];
        tbody.innerHTML = '';

        if (classes.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">لا يوجد حصص مجدولة لهذا اليوم</td></tr>';
        } else {
            classes.forEach(cls => {
                tbody.innerHTML += `
                    <tr>
                        <td><strong>${cls.course_name}</strong></td>
                        <td>${cls.teacher_name}</td>
                        <td><span class="badge bg-secondary">${cls.room_name}</span></td>
                        <td>${cls.sch_start_time}</td>
                        <td>${cls.sch_end_time}</td>
                    </tr>`;
            });
        }
        new bootstrap.Modal(document.getElementById('todayClassesModal')).show();
    });
});

// =================== دوال مساعدة ===================
function checkPermissions() {
    const userRole = localStorage.getItem('usr_role');

    if (!userRole) {
        window.location.href = '/Mulhem_Education_Center/login';
        return;
    }

    if (userRole === 'accountant') {
        // إخفاء العناصر من القائمة
        const forbiddenItems = ['menu-teachers', 'menu-courses', 'menu-settings'];
        forbiddenItems.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });

        // حماية الصفحات إذا حاول الدخول يدوياً
        const path = window.location.pathname;
        if (path.includes('teachers') || path.includes('courses') || path.includes('advanced-settings')) {
            window.location.href = '/Mulhem_Education_Center/main';
        }

        // حذف أي أزرار أدمن داخل الصفحات المسموحة
        document.querySelectorAll('.admin-only').forEach(el => el.remove());
    }
}

// 1. تعريف المتغير العام لتخزين البيانات
let dashboardData = null;

// 2. دالة جلب البيانات من السيرفر (تشتغل أول ما تفتح الصفحة)
async function fetchDashboardStats() {
    try {
        const response = await fetch('/api/dashboard/stats');
        const data = await response.json();
        
        // حفظ البيانات كاملة للاستخدام عند الضغط
        dashboardData = data; 

        // تحديث الأرقام الظاهرة على الكروت
        if(document.getElementById('statStudents')) document.getElementById('statStudents').innerText = data.studentsCount ?? 0;
        if(document.getElementById('statTeachers')) document.getElementById('statTeachers').innerText = data.teachersCount ?? 0;
        if(document.getElementById('statCourses'))  document.getElementById('statCourses').innerText = data.activeOfferings ?? 0;
        if(document.getElementById('statIncome'))   document.getElementById('statIncome').innerText = (data.todayIncome ?? 0) + " ₪";
        
        console.log("تم تحميل البيانات بنجاح:", dashboardData);
    } catch (err) {
        console.error("خطأ في جلب البيانات:", err);
    }
}

// 3. ربط الكروت بحدث الضغط (Listeners)
document.addEventListener('DOMContentLoaded', () => {
    // تشغيل جلب البيانات فور تحميل الصفحة
    fetchDashboardStats();

    // برمجة كرت الطلاب
    document.getElementById('studentsTodayCard')?.addEventListener('click', () => {
        const students = dashboardData?.details?.todayStudents;
        if (!students || students.length === 0) {
            return;
        }

        const tbody = document.getElementById('todayStudentsTableBody');
        tbody.innerHTML = ''; 
        students.forEach(std => {
            tbody.innerHTML += `
                <tr>
                    <td><strong>${std.student_name}</strong></td>
                    <td>${std.course_name}</td>
                    <td><span class="badge bg-info">${std.room_name}</span></td>
                    <td>${std.sch_start_time}</td>
                    <td>${std.phone}</td>
                </tr>`;
        });
        const modal = new bootstrap.Modal(document.getElementById('todayStudentsModal'));
        modal.show();
    });

    // برمجة كرت الحصص (دورات نشطة)
    document.getElementById('coursesTodayCard')?.addEventListener('click', () => {
        const classes = dashboardData?.details?.todayClasses;
        if (!classes || classes.length === 0) {
            return;
        }

        const tbody = document.getElementById('todayClassesTableBody');
        tbody.innerHTML = '';
        classes.forEach(cls => {
            tbody.innerHTML += `
                <tr>
                    <td><strong>${cls.course_name}</strong></td>
                    <td>${cls.teacher_name}</td>
                    <td><span class="badge bg-secondary">${cls.room_name}</span></td>
                    <td>${cls.sch_start_time}</td>
                    <td>${cls.sch_end_time}</td>
                </tr>`;
        });
        const modal = new bootstrap.Modal(document.getElementById('todayClassesModal'));
        modal.show();
    });
});



// تنفيذ الوظيفة فور تحميل الصفحة
document.addEventListener('DOMContentLoaded', checkPermissions);


checkPermissions();

function toggleBankField() {
    const methodElem = document.getElementById('payMethod');
    const bankDiv = document.getElementById('bankAccountDiv');
    if (!methodElem || !bankDiv) return;
    if (methodElem.value === 'bank_transfer') bankDiv.classList.remove('d-none');
    else bankDiv.classList.add('d-none');
}

function showError(msg) {
    Swal.fire({ title: 'خطأ!', text: msg, icon: 'error', toast: true, position: 'top-end', showConfirmButton: false, timer: 3000 });
}

// =================== فتح المودال (تم التعديل هنا) ===================
function openPayModal(invId, studentName, remainingAmount, invDueDate, courseTitle, monthlyPrice) {
    if (!paymentModal) return;

    // تعبئة الحقول بناءً على المتغيرات الممررة للدالة
    const fields = {
        payInvId: invId,
        payStudentName: studentName,
        payStudentNameDisplay: studentName, // للعرض فقط
        payAmount: remainingAmount, // نقترح دفع كامل المبلغ المتبقي
        payCurrentDueDate: invDueDate,
        payCourseTitle: courseTitle,
        payCourseDisplay: courseTitle, // للعرض فقط
        payTotalRemaining: remainingAmount,
        payMonthlyPrice: monthlyPrice,
        payMethod: 'cash',
        payBankAccountName: '',
        payNotes: ''
    };

    for (const id in fields) {
        const elem = document.getElementById(id);
        if (elem) {
            if (elem.tagName === 'INPUT' || elem.tagName === 'SELECT' || elem.tagName === 'TEXTAREA') {
                elem.value = fields[id];
            } else {
                elem.innerText = fields[id];
            }
        }
    }

    toggleBankField(); // تحديث حالة ظهور حقل البنك
    paymentModal.show();
}

// =================== معالجة الدفع ===================
async function processPayment() {
    const elAmount = document.getElementById('payAmount');
    const elDebt = document.getElementById('payTotalRemaining');
    const elMonthly = document.getElementById('payMonthlyPrice');
    const elDueDate = document.getElementById('payCurrentDueDate');

    const cleanNumber = (val) => {
        if (!val) return 0;
        let cleaned = val.toString().replace(/[^\d.-]/g, ''); 
        return parseFloat(cleaned) || 0;
    };

    const amountPaid = cleanNumber(elAmount.value);
    const debt = cleanNumber(elDebt.value || elDebt.innerText);
    const monthlyPrice = cleanNumber(elMonthly.value || elMonthly.innerText);
    const currentDueDateStr = elDueDate.value || elDueDate.innerText;

    // جلب بيانات المستخدم من الـ LocalStorage
    const currentUserId = localStorage.getItem('userId');
    const staffName = localStorage.getItem('userName') || 'المحاسب المسؤول'; 

    if (amountPaid <= 0) {
        Swal.fire('تنبيه', 'يرجى إدخال مبلغ دفع صحيح', 'warning');
        return;
    }

    // --- معالجة وتحليل التاريخ الحالي ---
    let dateObj;
    let dateParts = currentDueDateStr.split(/[-/T ]/);
    if (dateParts[0].length === 4) {
        dateObj = new Date(currentDueDateStr);
    } else {
        dateObj = new Date(`${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`);
    }
    
    let nextDueDate = new Date(dateObj);
    nextDueDate.setHours(12, 0, 0, 0); 

    // --- المنطق الجديد والمحسن لحساب تاريخ الاستحقاق القادم ---
    let monthsToAdd = 0;

    if (amountPaid >= debt && debt > 0) {
        // بمجرد سداد الدين بالكامل، يتم ترحيل التاريخ شهراً واحداً تلقائياً
        monthsToAdd = 1;

        // حساب إذا كان هناك فائض يغطي شهوراً إضافية أخرى
        let surplus = amountPaid - debt;
        if (surplus > 0 && monthlyPrice > 0) {
            monthsToAdd += Math.floor(surplus / monthlyPrice);
        }
    } 
    // حالة إذا كان الطالب رصيده 0 ودفع مبلغاً جديداً مقدماً
    else if (debt <= 0 && amountPaid > 0 && monthlyPrice > 0) {
        monthsToAdd = Math.floor(amountPaid / monthlyPrice);
    }

    // تطبيق الإضافة على التاريخ إذا وجدت
    if (monthsToAdd > 0) {
        nextDueDate.setMonth(nextDueDate.getMonth() + monthsToAdd);
    }
    // -------------------------------------------------------

    const nextDueDateFormatted = nextDueDate.toLocaleDateString('ar-EG');
    const nextDueDateISO = nextDueDate.toISOString().split('T')[0];

    const method = document.getElementById('payMethod').value;
    const bankName = document.getElementById('payBankAccountName').value.trim();
    if (method === 'bank_transfer' && !bankName) {
        Swal.fire('تنبيه', 'يرجى إدخال اسم الحساب المُرسل منه الحوالة', 'warning');
        return;
    }

    // --- تعبئة الوصل قبل التحويل لصورة ---
    const receiptId = 'REC-' + Date.now().toString().slice(-6);
    
    // التأكد من وجود العناصر وتعبئتها
    if (document.getElementById('recId')) document.getElementById('recId').innerText = receiptId;
    if (document.getElementById('recDate')) document.getElementById('recDate').innerText = new Date().toLocaleDateString('ar-EG');
    if (document.getElementById('recName')) document.getElementById('recName').innerText = document.getElementById('payStudentName').value;
    
    if (document.getElementById('recStaffName')) {
        document.getElementById('recStaffName').innerText = staffName;
    }

    if (document.getElementById('recCourses')) {
        document.getElementById('recCourses').innerText = document.getElementById('payCourseTitle').value;
    }

    if (document.getElementById('recAmount')) document.getElementById('recAmount').innerText = amountPaid.toFixed(2) + " ₪";
    
    // حساب المتبقي وضمان عدم ظهوره بالسالب في الوصل
    if (document.getElementById('recRemaining')) {
        const remaining = Math.max(0, debt - amountPaid);
        document.getElementById('recRemaining').innerText = remaining.toFixed(2) + " ₪";
    }
    
    if (document.getElementById('recNextDue')) document.getElementById('recNextDue').innerText = nextDueDateFormatted;
    
    const bankInfo = document.getElementById('recBankInfo');
    if (method === 'bank_transfer' && bankInfo) {
        bankInfo.style.display = 'block';
        if (document.getElementById('recSenderAccount')) {
            document.getElementById('recSenderAccount').innerText = `(حوالة بنكية - حساب: ${bankName})`;
        }
    } else if (bankInfo) {
        bankInfo.style.display = 'none'; // إخفاء معلومات البنك في حال الدفع النقدي
    }

    Swal.fire({ title: 'جاري الحفظ والطباعة...', didOpen: () => Swal.showLoading() });
    
    try {
        const canvas = await html2canvas(document.getElementById('receiptContainer'), { scale: 2, useCORS: true });
        const imgData = canvas.toDataURL('image/jpeg', 0.8);

        const response = await fetch(`${API_URL}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                inv_id: document.getElementById('payInvId').value,
                amount: amountPaid,
                method: method,
                notes: document.getElementById('payNotes')?.value || "",
                collected_by: currentUserId,
                receiptImageBase64: imgData,
                studentName: document.getElementById('payStudentName').value,
                receiptId: receiptId,
                bankAccountName: bankName,
                nextDueDate: nextDueDateISO
            })
        });

        const result = await response.json();
        if (result.success) {
            await Swal.fire({ 
                icon: 'success', 
                title: 'تمت العملية', 
                text: `تم الحفظ بنجاح. الاستحقاق القادم: ${nextDueDateFormatted}` 
            });
            location.reload();
        } else {
            throw new Error(result.message);
        }
    } catch (error) {
        console.error(error);
        Swal.fire('خطأ', 'فشلت عملية الحفظ: ' + error.message, 'error');
    }
}

// =================== تحميل البيانات ===================
async function loadDashboardData() {
    try {
        const response = await fetch('/api/dashboard/stats'); 
        if (!response.ok) throw new Error('خطأ في الشبكة');
        const data = await response.json();

        const setText = (id, value) => { const el = document.getElementById(id); if (el) el.innerText = value; };
        setText('statStudents', data.studentsCount);
        setText('statTeachers', data.teachersCount);
        setText('statCourses', data.activeOfferings);
        setText('statIncome', Number(data.todayIncome).toLocaleString() + ' ₪');

        const tbody = document.getElementById('unpaidTable');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!data.unpaidInvoices.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-success">لا يوجد ديون مستحقة</td></tr>';
            return;
        }

        data.unpaidInvoices.forEach((row) => {
            const dueDate = new Date(row.inv_due_date);
            const today = new Date();
            const diffDays = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));

            let dateColor = 'text-dark';
            let dateText = dueDate.toLocaleDateString('ar-EG');
            if (diffDays < 0) { 
                dateColor = 'text-danger fw-bold'; 
                dateText += ` (متأخر ${Math.abs(diffDays)} يوم)`; 
            } else {
                dateText += ` (باقي ${diffDays} يوم)`;
            }

            const fullName = `${row.std_first_name} ${row.std_middle_name || ''} ${row.std_last_name || ''} ${row.std_family_name || ''}`.trim();

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><div class="fw-bold text-nowrap">${fullName}</div></td>
                <td><span class="badge bg-info text-dark">${row.crs_title}</span></td>
                <td dir="ltr" class="text-end">${row.std_phone_primary || '-'}</td>
                <td class="${dateColor}">${dateText}</td>
                <td class="text-danger fw-bold">${Number(row.remaining_balance).toLocaleString()} ₪</td>
                <td><span class="badge bg-secondary">${row.inv_status}</span></td> 
                <td>
                    <button class="btn btn-sm btn-success" 
                        onclick="openPayModal('${row.inv_id}', '${fullName}', ${row.remaining_balance}, '${row.inv_due_date}', '${row.crs_title}', ${row.enr_agreed_price || 0})">
                        <i class="fas fa-hand-holding-usd"></i> دفع
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) { console.error("خطأ في تحميل البيانات:", err); }
}

// المودال
const dailyReportModal = new bootstrap.Modal(document.getElementById('dailyReportModal'));

// عند الضغط على عنوان "إيرادات اليوم"
document.getElementById('todayIncomeTitle').addEventListener('click', async () => {
    try {
        // 1. استدعاء بيانات اليوم من السيرفر
        const response = await fetch('/api/dailyReport'); // لازم السيرفر يرجع إيرادات + مصاريف لليوم
        if (!response.ok) throw new Error('خطأ في جلب البيانات');
        const data = await response.json();

        // 2. تنظيف الجدول
        const tbody = document.getElementById('dailyReportBody');
        tbody.innerHTML = '';

        if (data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">لا توجد بيانات اليوم</td></tr>';
        } else {
            data.forEach(item => {
                // item.type = 'income' أو 'expense'
                // item.time = وقت الدفع/المصاريف
                // item.name = اسم الطالب أو وصف المصروف
                // item.amount = المبلغ
                // item.method = آلية الدفع أو نوع المصروف

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${item.time}</td>
                    <td>${item.name}</td>
                    <td class="${item.type === 'expense' ? 'text-danger' : 'text-success'}">${item.amount.toLocaleString()} ₪</td>
                    <td>${item.method}</td>
                `;
                tbody.appendChild(tr);
            });
        }

        // 3. فتح المودال
        dailyReportModal.show();
    } catch (err) {
        console.error(err);
        Swal.fire('خطأ', 'فشل تحميل التقرير اليومي: ' + err.message, 'error');
    }
});

// تعريف المودال (تأكد أنك عرفته في بداية الملف أو داخل الـ Event)
const teachersModalEl = document.getElementById('todayTeachersModal');
const teachersModal = new bootstrap.Modal(teachersModalEl);

// عند الضغط على كرت المدرسين
// (غيّر 'teachersCountCard' للـ ID الموجود عندك في الـ HTML للعنصر القابل للضغط)
document.getElementById('teachersCountCard').addEventListener('click', async () => {
    // جعل المؤشر pointer عشان يعرف المستخدم إنه قابل للضغط
    document.getElementById('teachersCountCard').style.cursor = 'pointer'; 

    try {
        // 1. عرض مؤشر تحميل بسيط داخل الجدول قبل جلب البيانات
        const tbody = document.getElementById('todayTeachersBody');
        tbody.innerHTML = '<tr><td colspan="4" class="text-center py-4"><i class="fas fa-spinner fa-spin text-primary"></i> جاري التحميل...</td></tr>';
        
        // فتح المودال فوراً
        teachersModal.show();

        // 2. طلب البيانات من السيرفر
        const response = await fetch('/api/dailyTeachers');
        if (!response.ok) throw new Error('فشل جلب البيانات');
        
        const teachers = await response.json();

        // 3. تنظيف الجدول وتعبئة البيانات
        tbody.innerHTML = '';

        if (teachers.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">لا يوجد مدرسين مسجلين لهذا اليوم</td></tr>';
        } else {
            teachers.forEach(t => {
                // تنسيق الاسم
                const fullName = `${t.tch_first_name} ${t.tch_middle_name} ${t.tch_family_name || ''}`;
                
                // تنسيق الوقت (إزالة الثواني)
                const start = t.avl_start_time.substring(0, 5);
                const end = t.avl_end_time.substring(0, 5);

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td class="px-4 fw-bold">${fullName}</td>
                    <td><span class="badge bg-info-subtle text-info-emphasis">${t.tch_specialization || 'عام'}</span></td>
                    <td class="text-nowrap dir-ltr"><i class="far fa-clock text-muted me-1"></i> ${start} - ${end}</td>
                    <td class="font-monospace dir-ltr text-end">${t.tch_phone_primary}</td>
                `;
                tbody.appendChild(tr);
            });
        }

    } catch (error) {
        console.error(error);
        const tbody = document.getElementById('todayTeachersBody');
        tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger py-3">حدث خطأ: ${error.message}</td></tr>`;
    }
});




const sidebar = document.getElementById('sidebar');
const brandLogo = document.getElementById('brandLogo');
const mainContent = document.querySelector('.main-content');

brandLogo.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');
});