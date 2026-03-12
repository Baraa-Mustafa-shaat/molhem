const API_BASE_URL = "http://localhost:3000/api";

// إضافة تنسيق مخصص للنوافذ المنبثقة (نضعه برمجياً)
const style = document.createElement('style');
style.innerHTML = `
    .fancy-popup {
        border-radius: 20px !important;
        padding: 2rem !important;
        font-family: 'Cairo', sans-serif !important;
    }
    .fancy-title {
        color: #2c3e50;
        font-weight: 800 !important;
        font-size: 1.5rem !important;
        margin-bottom: 1.5rem !important;
    }
    .swal-form-group {
        text-align: right;
        margin-bottom: 15px;
    }
    .swal-form-group label {
        display: block;
        font-weight: 600;
        margin-bottom: 5px;
        color: #555;
        font-size: 0.9rem;
    }
    .swal-custom-input {
        width: 100%;
        padding: 12px 15px !important;
        border-radius: 10px !important;
        border: 1px solid #ddd !important;
        font-size: 1rem !important;
        transition: all 0.3s;
    }
    .swal-custom-input:focus {
        border-color: #3085d6 !important;
        box-shadow: 0 0 8px rgba(48,133,214,0.2) !important;
        outline: none;
    }
    .swal-footer {
        border-top: 1px solid #eee;
        margin-top: 20px;
        padding-top: 15px;
    }
`;
document.head.appendChild(style);

document.addEventListener('DOMContentLoaded', () => {
    initSidebar();
    loadUsers();
});

function initSidebar() {
    const toggleBtn = document.getElementById('sidebarToggle');
    if (toggleBtn) {
        toggleBtn.onclick = () => {
            document.getElementById('sidebar').classList.toggle('collapsed');
            document.getElementById('mainContent').classList.toggle('expanded');
        };
    }
}

const logoutBtn = document.getElementById('logoutBtn');

if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
        e.preventDefault(); // منع الانتقال التلقائي

        Swal.fire({
            title: 'هل تريد الخروج؟',
            text: 'سيتم مسح كافة البيانات المسجلة والخروج من النظام.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'نعم، خروج',
            cancelButtonText: 'إلغاء',
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            reverseButtons: true // عشان الترتيب العربي (إلغاء على اليمين وتأكيد على اليسار)
        }).then((result) => {
            if (result.isConfirmed) {
                // 1. مسح اللوكال ستورج بالكامل
                localStorage.clear();
                
                // 2. مسح السيشن ستورج (احتياطاً لو بتستخدمه)
                sessionStorage.clear();

                // 3. التوجه للرابط الأساسي اللي حددته
                window.location.href = 'http://localhost:3000/Mulhem_Education_Center/login';
            }
        });
    });
}

// قاموس لترجمة الـ Roles للعرض فقط
const roleArabic = {
    'admin': 'مدير نظام',
    'reception': 'استقبال',
    'teacher': 'مدرس',
    'accountant': 'محاسب'
};

async function loadUsers() {
    try {
        const response = await fetch(`${API_BASE_URL}/users`);
        const users = await response.json();
        const tbody = document.getElementById('usersListBody');
        
        if (!tbody) return;
        tbody.innerHTML = ''; 

        users.forEach(user => {
            // نجهز البيانات بشكل منفصل
            const uId = user.usr_id;
            const uName = user.usr_username;
            const uRole = roleArabic[user.usr_role] || user.usr_role;
            const uActive = user.usr_is_active;

            // نضع البيانات في صف الجدول
            const row = document.createElement('tr');
            row.innerHTML = `
                <td>
                    <div class="fw-bold text-dark">${uName}</div>
                    <small class="text-muted">ID: #${uId}</small>
                </td>
                <td>${uName}</td>
                <td><span class="badge bg-info text-dark">${uRole}</span></td>
                <td>
                    <div class="d-flex gap-2">
                        <span class="badge ${uActive ? 'bg-success' : 'bg-danger'}">
                            ${uActive ? 'نشط' : 'معطل'}
                        </span>
                        <button class="btn btn-sm btn-outline-primary" id="edit-${uId}">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-danger" id="delete-${uId}">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(row);

            // ربط الأزرار بالأحداث برمجياً (أضمن طريقة في العالم)
            document.getElementById(`edit-${uId}`).onclick = () => openEditModal(user);
            document.getElementById(`delete-${uId}`).onclick = () => deleteUser(uId);
        });
    } catch (e) {
        console.error("خطأ في تحميل الجدول:", e);
    }
}

// نافذة التعديل (تظهر عند الضغط على أيقونة التعديل)
async function openEditModal(user) {
    const { value: formValues } = await Swal.fire({
        title: '<div class="fancy-title"><i class="fas fa-user-edit me-2"></i> تعديل بيانات الحساب</div>',
        html: `
            <div class="swal-form-group">
                <label>اسم المستخدم</label>
                <input id="edit-user" class="swal-custom-input" value="${user.usr_username}">
            </div>
            <div class="swal-form-group">
                <label>كلمة المرور (واضحة)</label>
                <input id="edit-pass" type="text" class="swal-custom-input" value="${user.password || ''}" placeholder="اتركه فارغاً للحفاظ على القديمة">
            </div>
            <div class="swal-form-group">
                <label>الصلاحية</label>
                <select id="edit-role" class="swal-custom-input">
                    <option value="admin" ${user.usr_role === 'admin' ? 'selected' : ''}>مدير نظام</option>
                    <option value="reception" ${user.usr_role === 'reception' ? 'selected' : ''}>استقبال</option>
                    <option value="teacher" ${user.usr_role === 'teacher' ? 'selected' : ''}>مدرس</option>
                    <option value="accountant" ${user.usr_role === 'accountant' ? 'selected' : ''}>محاسب</option>
                </select>
            </div>
            <div class="d-flex align-items-center justify-content-center p-3 bg-light rounded-3 mt-3">
                <div class="form-check form-switch p-0 m-0">
                    <input class="form-check-input" type="checkbox" id="edit-status" ${user.usr_is_active ? 'checked' : ''} style="width: 2.5em; height: 1.2em; cursor:pointer;">
                    <label class="form-check-label fw-bold ms-2" id="status-label" for="edit-status">حالة الحساب: ${user.usr_is_active ? 'نشط' : 'معطل'}</label>
                </div>
            </div>
        `,
        customClass: { popup: 'fancy-popup' },
        confirmButtonText: 'تحديث البيانات',
        confirmButtonColor: '#27ae60',
        showCancelButton: true,
        cancelButtonText: 'إلغاء',
        didOpen: () => {
            // إضافة مستمع لحدث التغيير في التوجل لتحديث النص فوراً
            const checkbox = document.getElementById('edit-status');
            const label = document.getElementById('status-label');
            checkbox.addEventListener('change', () => {
                label.innerText = `حالة الحساب: ${checkbox.checked ? 'نشط' : 'معطل'}`;
            });
        },
        preConfirm: () => ({
            userId: user.usr_id,
            username: document.getElementById('edit-user').value,
            password: document.getElementById('edit-pass').value,
            role: document.getElementById('edit-role').value,
            status: document.getElementById('edit-status').checked
        })
    });

    if (formValues) {
        try {
            // 1. إرسال طلب التحديث للسيرفر
            const response = await fetch(`${API_BASE_URL}/users/update`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formValues)
            });

            const result = await response.json();

            if (response.ok) {
                // 2. التحقق: هل المستخدم المعدل هو "أنا"؟
                const myCurrentId = localStorage.getItem('userId');

                if (formValues.userId === myCurrentId) {
                    // إذا عدلت نفسي، أظهر رسالة تنبيه ثم اخرج
                    await Swal.fire({
                        icon: 'warning',
                        title: 'تم تعديل بياناتك الشخصية',
                        text: 'يجب تسجيل الخروج وإعادة الدخول لتفعيل الصلاحيات الجديدة.',
                        confirmButtonText: 'موافق'
                    });
                    
                    // التوجه لرابط الخروج الرسمي
                    window.location.href = '/Mulhem_Education_Center/logout';
                } else {
                    // إذا عدلت مستخدم آخر، فقط حدث الجدول
                    Swal.fire({ 
                        icon: 'success', 
                        title: 'تم التحديث!', 
                        text: 'تم تعديل بيانات المستخدم بنجاح.',
                        timer: 2000, 
                        showConfirmButton: false 
                    });
                    loadUsers(); 
                }
            } else {
                throw new Error(result.message || 'فشل التحديث');
            }
        } catch (err) {
            Swal.fire({ icon: 'error', title: 'خطأ في التحديث', text: err.message });
        }
    }
}

// إضافة مستخدم جديد (بالقيم المسموحة)
async function addUser() {
    const { value: formValues } = await Swal.fire({
        title: '<div class="fancy-title"><i class="fas fa-user-plus me-2"></i> إضافة كادر جديد</div>',
        html: `
            <div class="swal-form-group">
                <label><i class="fas fa-user me-1"></i> اسم المستخدم</label>
                <input id="add-user" class="swal-custom-input" placeholder="مثلاً: ahmad_2024">
            </div>
            <div class="swal-form-group">
                <label><i class="fas fa-lock me-1"></i> كلمة المرور</label>
                <input id="add-pass" type="text" class="swal-custom-input" placeholder="كلمة مرور قوية">
            </div>
            <div class="swal-form-group">
                <label><i class="fas fa-shield-alt me-1"></i> الصلاحية في النظام</label>
                <select id="add-role" class="swal-custom-input">
                    <option value="admin">مدير نظام (Admin)</option>
                    <option value="reception">موظف استقبال (Reception)</option>
                    <option value="teacher">مدرس (Teacher)</option>
                    <option value="accountant">محاسب (Accountant)</option>
                </select>
            </div>
        `,
        customClass: { popup: 'fancy-popup' },
        showCancelButton: true,
        confirmButtonText: 'حفظ الموظف',
        cancelButtonText: 'إلغاء',
        confirmButtonColor: '#3085d6',
        preConfirm: () => {
            const user = document.getElementById('add-user').value;
            const pass = document.getElementById('add-pass').value;
            if (!user || !pass) {
                Swal.showValidationMessage('يرجى تعبئة كافة الحقول');
                return false;
            }
            return {
                username: user,
                pass: pass,
                role: document.getElementById('add-role').value
            };
        }
    });

    if (formValues) {
        const res = await fetch(`${API_BASE_URL}/users/add`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(formValues)
        });
        if (res.ok) {
            Swal.fire({ icon: 'success', title: 'تمت الإضافة بنجاح', timer: 1500, showConfirmButton: false });
            loadUsers();
        }
    }
}

async function deleteUser(id) {
    const result = await Swal.fire({
        title: 'هل أنت متأكد؟',
        text: "سيتم حذف الحساب نهائياً ولا يمكن التراجع!",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#e74c3c',
        cancelButtonText: 'إلغاء',
        confirmButtonText: 'نعم، احذف الآن',
        customClass: { popup: 'fancy-popup' } // لنحافظ على الفخامة
    });

    if (result.isConfirmed) {
        try {
            const response = await fetch(`${API_BASE_URL}/users/${id}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                Swal.fire({ icon: 'success', title: 'تم الحذف بنجاح', timer: 1500, showConfirmButton: false });
                loadUsers(); // تحديث الجدول فوراً
            } else {
                Swal.fire('خطأ', 'تعذر الحذف من السيرفر', 'error');
            }
        } catch (error) {
            console.error("Delete Fetch Error:", error);
            Swal.fire('خطأ اتصال', 'السيرفر لا يستجيب', 'error');
        }
    }
}

async function printWeeklySchedule() {
    try {
        const res = await fetch(`${API_BASE_URL}/reports/weekly`);
        const data = await res.json();

        const printWin = window.open('', '_blank');
        printWin.document.write(`
            <html>
            <head>
                <title>الجدول الأسبوعي - أكاديمية القمة</title>
                <style>
                    body { font-family: 'Arial', sans-serif; direction: rtl; padding: 20px; }
                    h1 { text-align: center; color: #2c3e50; }
                    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    th, td { border: 1px solid #000; padding: 10px; text-align: center; }
                    th { background-color: #f2f2f2; }
                    @media print { @page { size: A4 landscape; } }
                </style>
            </head>
            <body onload="window.print()">
                <h1>الجدول الأسبوعي العام</h1>
                <table>
                    <thead>
                        <tr>
                            <th>اليوم</th>
                            <th>الوقت</th>
                            <th>المادة</th>
                            <th>المدرس</th>
                            <th>القاعة</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.map(d => `
                            <tr>
                                id="test"
                                <td>${d.session_day}</td>
                                <td>${d.session_start_time}</td>
                                <td>${d.course_name}</td>
                                <td>${d.teacher_name}</td>
                                <td>${d.room_name}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </body>
            </html>
        `);
        printWin.document.close();
    } catch (err) {
        Swal.fire('خطأ', 'تأكد من تشغيل السيرفر وصحة البيانات', 'error');
    }
}

async function printIndividualSchedules(type) { 
    try {
        const endpoint = type === 'teachers' ? 'teachers-schedules' : 'students-schedules';
        const res = await fetch(`${API_BASE_URL}/reports/${endpoint}`);
        let rawData = await res.json();

        // 1. فلترة إضافية في الفرونت أند (للأمان) لضمان عدم طباعة أي دورة منتهية
        // ملاحظة: يفضل أن تكون هذه الفلترة داخل الكوري في السيرفر كما فعلنا سابقاً
        const activeData = rawData.filter(d => d.ofr_status !== 'finished');

        if (activeData.length === 0) {
            Swal.fire('تنبيه', 'لا يوجد جداول جارية لطباعتها حالياً', 'info');
            return;
        }

        // 2. تجميع البيانات فقط للدورات النشطة
        const grouped = activeData.reduce((acc, curr) => {
            const name = type === 'teachers' ? curr.teacher_name : curr.student_name;
            if (!acc[name]) acc[name] = [];
            acc[name].push(curr);
            return acc;
        }, {});

        const printWin = window.open('', '_blank');
        let html = `
            <html>
            <head>
                <title>طباعة الجداول الفردية</title>
                <style>
                    body { margin: 0; padding: 0; direction: rtl; font-family: 'Arial'; background: #f5f5f5; }
                    .a4-page { 
                        width: 210mm; min-height: 297mm; 
                        display: flex; flex-wrap: wrap; align-content: flex-start;
                        page-break-after: always; background: white; margin: auto;
                    }
                    .a6-card { 
                        width: 105mm; height: 148.5mm; 
                        border: 0.5mm dashed #ccc; /* خط منقط للقص */
                        box-sizing: border-box; padding: 10mm;
                        display: flex; flex-direction: column;
                    }
                    .header { text-align: center; border-bottom: 2px solid #000; margin-bottom: 10px; padding-bottom: 5px; }
                    .header h3 { margin: 5px 0; font-size: 18px; }
                    table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 10px; }
                    th, td { border: 1px solid #333; padding: 6px; text-align: center; }
                    th { background: #eee; }
                    .footer-note { margin-top: auto; font-size: 10px; text-align: center; color: #666; }
                    @media print { 
                        body { background: none; }
                        .a4-page { margin: 0; border: none; }
                    }
                </style>
            </head>
            <body onload="setTimeout(() => { window.print(); }, 500)">
                <div class="a4-page">`;

        let i = 0;
        for (let name in grouped) {
            // كل 4 كروت (A6) يفتح صفحة A4 جديدة
            if (i > 0 && i % 4 === 0) html += `</div><div class="a4-page">`;
            
            html += `
                <div class="a6-card">
                    <div class="header">
                        <h3>أكاديمية القمة التعليمية</h3>
                        <p style="margin:0; font-weight:bold;">جدول ${type === 'teachers' ? 'الأستاذ' : 'الطالب'}: ${name}</p>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th>اليوم</th>
                                <th>الوقت</th>
                                <th>المادة/القاعة</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${grouped[name].map(r => `
                                <tr>
                                    <td>${r.session_day}</td>
                                    <td>${r.session_start_time.substring(0,5)}</td>
                                    <td>${r.course_name} <br> <small>(${r.room_name})</small></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    <div class="footer-note">تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG')}</div>
                </div>`;
            i++;
        }

        html += `</div></body></html>`;
        printWin.document.write(html);
        printWin.document.close();

    } catch (err) {
        console.error(err);
        Swal.fire('خطأ', 'حدث مشكلة أثناء تحضير الجداول للطباعة', 'error');
    }
}

async function downloadWeeklyAsImage() {
    try {
        Swal.fire({ title: 'جاري تجهيز المخطط الفعلي...', didOpen: () => Swal.showLoading() });

        // جلب البيانات (الـ API الآن يرسل فقط الدورات غير المنتهية)
        const res = await fetch(`${API_BASE_URL}/reports/weekly`);
        const data = await res.json();
        
        // إعدادات الوقت والأيام
        const timeSlots = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00"];
        const days = ["السبت", "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
        const allRooms = [...new Set(data.map(d => d.room_name))].sort();

        // إعداد تاريخ وطابع الطبعة (الوقت الحالي)
        const now = new Date();
        const printDate = now.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
        const printTime = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });

        const timeToNum = (t) => {
            if (!t) return 0;
            const p = t.split(':');
            return parseInt(p[0]) + (parseInt(p[1]) / 60);
        };

        const tempContainer = document.createElement('div');
        tempContainer.style.cssText = 'position:fixed; left:-9999px; width:2600px; background:white; padding:20px; direction:rtl;';

        let html = `
            <div style="border:5px solid black; padding:30px; background:white; font-family:Arial, sans-serif;">
                <h1 style="text-align:center; font-size:50px; margin:0; padding-bottom:10px;">مخطط إشغال القاعات (الحصص الجارية)</h1>
                <p style="text-align:center; font-size:24px; color:#000; margin-bottom:20px; border-bottom:3px double black; padding-bottom:15px; font-weight:bold;">
                    تاريخ استخراج المخطط: ${printDate} | الساعة: ${printTime}
                </p>
                
                <table style="width:100%; border-collapse:collapse; border:3px solid black; table-layout:fixed;">
                    <thead>
                        <tr style="background:#f0f0f0; height:70px;">
                            <th style="border:2px solid black; width:130px; font-size:24px;">اليوم</th>
                            <th style="border:2px solid black; width:130px; font-size:24px;">القاعة</th>
                            ${timeSlots.map(t => `<th style="border:2px solid black; font-size:16px; background:#e0e0e0;">${t}</th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>`;

        days.forEach(day => {
            const dayData = data.filter(d => d.session_day === day);
            // إخفاء اليوم بالكامل إذا لم تكن هناك حصص نشطة
            if (dayData.length === 0) return;

            // تحديد القاعات التي بها حصص فقط لهذا اليوم
            const activeRoomsInDay = allRooms.filter(room => 
                dayData.some(d => d.room_name === room)
            );

            activeRoomsInDay.forEach((room, rIdx) => {
                html += `<tr style="height:115px;">`;
                
                if (rIdx === 0) {
                    html += `<td rowspan="${activeRoomsInDay.length}" style="border:3px solid black; font-weight:bold; font-size:32px; background:#f9f9f9; text-align:center; vertical-align:middle;">${day}</td>`;
                }
                
                html += `<td style="border:2px solid black; font-weight:bold; background:#fff; font-size:22px; text-align:center;">${room}</td>`;

                for (let i = 0; i < timeSlots.length; i++) {
                    const slot = timeSlots[i];
                    const slotNum = timeToNum(slot);
                    
                    const session = dayData.find(d => {
                        const start = timeToNum(d.session_start_time);
                        return d.room_name === room && (slotNum >= start && slotNum < start + 0.5);
                    });

                    if (session) {
                        const startNum = timeToNum(session.session_start_time);
                        const endNum = timeToNum(session.session_end_time);
                        let span = Math.round((endNum - startNum) * 2);
                        if (span < 1) span = 1;

                        const bgColor = stringToSimpleColor(session.course_name);

                        html += `
                            <td colspan="${span}" style="background:${bgColor}; border:3px solid black; padding:0; position:relative;">
                                <div style="display:flex; flex-direction:column; justify-content:center; align-items:center; height:100%; border:2px solid #000;">
                                    <div style="font-weight:bold; font-size:24px; color:black; text-align:center;">${session.course_name}</div>
                                    <div style="font-size:20px; color:#111;">${session.teacher_name}</div>
                                    <div style="font-size:16px; font-weight:bold; border:1px solid black; padding:2px 10px; margin-top:5px; background:white;">
                                        ${session.session_start_time.substring(0,5)} - ${session.session_end_time.substring(0,5)}
                                    </div>
                                </div>
                            </td>`;
                        
                        i += (span - 1);
                    } else {
                        html += `<td style="border:1px solid #ccc; background:#fff;"></td>`;
                    }
                }
                html += `</tr>`;
            });
            // فاصل أسود للفصل بين الأيام بوضوح
            html += `<tr style="height:10px; background:black;"><td colspan="${timeSlots.length + 2}"></td></tr>`;
        });

        html += `</tbody></table></div>`;
        tempContainer.innerHTML = html;
        document.body.appendChild(tempContainer);

        const canvas = await html2canvas(tempContainer, { scale: 2 });
        document.body.removeChild(tempContainer);

        const link = document.createElement('a');
        link.download = `مخطط_إشغال_القمة_${now.getTime()}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
        Swal.close();

    } catch (err) {
        console.error(err);
        Swal.fire('خطأ', 'تعذر تصدير المخطط حالياً', 'error');
    }
}

function stringToSimpleColor(str) {
    const colors = ['#FFD700', '#ADD8E6', '#90EE90', '#FFB6C1', '#FFA07A', '#DDA0DD', '#B0E0E6'];
    let hash = 0;
    for (let i = 0; i < str.length; i++) { hash = str.charCodeAt(i) + ((hash << 5) - hash); }
    return colors[Math.abs(hash) % colors.length];
}

async function printTeachersPDF() {
    try {
        const res = await fetch(`${API_BASE_URL}/reports/teachers-schedules`);
        const data = await res.json();

        if (!data || data.length === 0) {
            return Swal.fire('تنبيه', 'لا توجد حصص فعالة حالياً', 'info');
        }

        const groupedByTeacher = data.reduce((acc, curr) => {
            const name = curr.teacher_full_name || 'مدرس غير معروف';
            if (!acc[name]) acc[name] = [];
            acc[name].push(curr);
            return acc;
        }, {});

        const teacherNames = Object.keys(groupedByTeacher);

        // 1. إنشاء الحاوية الشفافة (الشبح) لضمان الرسم الصحيح
        const container = document.createElement('div');
        container.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: white;
            z-index: -99999;
            opacity: 0.01;
            pointer-events: none;
            overflow: auto;
        `;
        
        const element = document.createElement('div');
        element.style.width = '105mm';
        element.style.direction = 'rtl';
        container.appendChild(element);
        document.body.appendChild(container);

        let cardsHtml = '';
        teacherNames.forEach((teacherName, index) => {
            const pageBreak = (index === teacherNames.length - 1) ? '' : 'page-break-after: always;';

            cardsHtml += `
            <div style="width: 105mm; height: 147.5mm; ${pageBreak} padding: 6mm; box-sizing: border-box; background: #ffffff; position: relative; font-family: 'Segoe UI', Arial, sans-serif; overflow: hidden; margin: 0;">
                
                <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; border: 6px solid #1e3a8a; pointer-events: none; z-index: 10; box-sizing: border-box;"></div>
                <div style="position: absolute; top: 2mm; left: 2mm; right: 2mm; bottom: 2mm; border: 1.5px solid #d4af37; pointer-events: none; z-index: 10; box-sizing: border-box;"></div>

                <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); font-size: 60px; color: rgba(30, 58, 138, 0.03); font-weight: 900; white-space: nowrap; pointer-events: none; z-index: 1;">
                    MOLHAM CENTER
                </div>

                <div style="text-align: center; margin-top: 5mm; margin-bottom: 18mm; position: relative; z-index: 5;">
                    <div style="font-size: 26px; font-weight: 900; color: #1e3a8a; text-shadow: 1px 1px 2px rgba(0,0,0,0.1);">مركز ملهم التعليمي</div>
                    <div style="font-size: 12px; font-weight: bold; color: #d4af37; letter-spacing: 3px; margin-top: -5px;">MOLHAM EDUCATIONAL CENTER</div>
                    <div style="display: flex; align-items: center; justify-content: center; margin-top: 8px;">
                        <div style="height: 1px; width: 30mm; background: linear-gradient(to left, transparent, #1e3a8a);"></div>
                        <div style="width: 8px; height: 8px; background: #d4af37; transform: rotate(45deg); margin: 0 10px;"></div>
                        <div style="height: 1px; width: 30mm; background: linear-gradient(to right, transparent, #1e3a8a);"></div>
                    </div>
                </div>

                <div style="position: relative; margin-bottom: 25px; z-index: 15; display: flex; justify-content: flex-start;">
                    <div style="background: #1e3a8a; color: white; padding: 12px 20px 12px 35px; border-radius: 50px 0 0 50px; margin-right: -6.5mm; display: inline-block; min-width: 75%; box-shadow: 3px 3px 10px rgba(0,0,0,0.1); border-left: 3px solid #d4af37;">
                        <span style="font-size: 16px; opacity: 0.9; display: block; color: #d4af37; font-weight: bold;">الأستاذ القدير </span>
                        <span style="font-size: 19px; font-weight: 900;"><span> أ</span> . ${teacherName}</span>
                    </div>
                </div>

                <table style="width: 100%; border-collapse: collapse; font-size: 12px; position: relative; z-index: 5; background: white;">
                    <thead>
                        <tr style="background: #f8fafc;">
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">اليوم</th>
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">الموعد</th>
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">المادة والقاعة</th>
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">الفئة</th>
                        </tr>
                    </thead>
                    <tbody>`;

            groupedByTeacher[teacherName].forEach(row => {
                let gColor = '#64748b'; let gLabel = 'مختلط';
                if (row.gender === 'M') { gLabel = 'ذكور'; gColor = '#2563eb'; }
                else if (row.gender === 'F') { gLabel = 'إناث'; gColor = '#db2777'; }

                cardsHtml += `
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px; text-align: center; font-weight: bold; color: #334155;">${row.session_day}</td>
                        <td style="padding: 10px; text-align: center; font-size: 10px; color: #475569;">
                            ${row.start_time.substring(0,5)} <br> ${row.end_time.substring(0,5)}
                        </td>
                        <td style="padding: 10px; text-align: center;">
                            <div style="font-weight: 800; color: #1e293b;">${row.course_name}</div>
                            <div style="color: #d97706; font-size: 10px; font-weight: bold; margin-top: 2px;">📍 ${row.room_name}</div>
                        </td>
                        <td style="padding: 10px; text-align: center;">
                            <span style="border: 1px solid ${gColor}; color: ${gColor}; padding: 2px 8px; border-radius: 4px; font-size: 9px; font-weight: bold; background: white;">
                                ${gLabel}
                            </span>
                        </td>
                    </tr>`;
            });

            cardsHtml += `
                    </tbody>
                </table>

                <div style="margin-top: 20px; text-align: center; position: relative; z-index: 5;">
                    <div style="font-size: 13px; color: #1e3a8a; font-weight: 900; margin-bottom: 5px;">
                        <span> للتواصل</span>: 0567950009
                    </div>
                    <div style="font-size: 9px; color: #344f75ff; letter-spacing: 1px;">
                        MOLHAM EDUCATIONAL CENTER 
                    </div>
                </div>
            </div>`;
        });
        
        element.innerHTML = cardsHtml;

        const opt = {
            margin: 0,
            filename: `بطاقات_المدرسين_مركز_ملهم.pdf`,
            image: { type: 'jpeg', quality: 1 },
            html2canvas: { 
                scale: 2.5, 
                useCORS: true, 
                letterRendering: true,
                backgroundColor: '#ffffff',
                scrollY: 0,
                scrollX: 0
            },
            jsPDF: { unit: 'mm', format: 'a6', orientation: 'portrait' }
        };

        Swal.fire({
            title: 'جاري صب الإبداع...',
            html: 'يتم الآن توليد <b>' + teacherNames.length + '</b> بطاقة مدرسين',
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        window.scrollTo(0, 0);

        setTimeout(() => {
            html2pdf().set(opt).from(element).save().then(() => {
                document.body.removeChild(container);
                Swal.fire({ icon: 'success', title: 'تم التحميل!', timer: 2000 });
            });
        }, 1200);

    } catch (err) {
        console.error(err);
        Swal.fire('خطأ', 'فشل النظام في توليد بطاقات المدرسين!', 'error');
    }
}

async function printStudentsPDF() {
    try {
        const res = await fetch(`${API_BASE_URL}/reports/students-schedules`);
        const data = await res.json();

        if (!data || data.length === 0) {
            return Swal.fire('تنبيه', 'لا توجد جداول طلاب حالياً', 'info');
        }

        const groupedByStudent = data.reduce((acc, curr) => {
            const name = curr.student_full_name || 'طالب غير معروف';
            if (!acc[name]) acc[name] = [];
            acc[name].push(curr);
            return acc;
        }, {});

        const element = document.createElement('div');
        element.style.width = '105mm';
        element.style.direction = 'rtl';
        // شلنا أي style إضافي هون عشان يكون زي المدرسين بالضبط

        const studentNames = Object.keys(groupedByStudent);

        let cardsHtml = '';
        studentNames.forEach((studentName, index) => {
            const pageBreak = (index === studentNames.length - 1) ? '' : 'page-break-after: always;';

            cardsHtml += `
            <div style="width: 105mm; height: 147.5mm; ${pageBreak} padding: 6mm; box-sizing: border-box; background: #ffffff; position: relative; font-family: 'Segoe UI', Arial, sans-serif; overflow: hidden;">
                
                <div style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; border: 6px solid #1e3a8a; pointer-events: none; z-index: 10;"></div>
                <div style="position: absolute; top: 2mm; left: 2mm; right: 2mm; bottom: 2mm; border: 1.5px solid #d4af37; pointer-events: none; z-index: 10;"></div>

                <div style="position: absolute; top: 0; right: 0; width: 20mm; height: 20mm; background: linear-gradient(135deg, #d4af37 15%, transparent 15%); z-index: 11;"></div>
                <div style="position: absolute; bottom: 0; left: 0; width: 20mm; height: 20mm; background: linear-gradient(-45deg, #d4af37 15%, transparent 15%); z-index: 11;"></div>

                <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-30deg); font-size: 60px; color: rgba(30, 58, 138, 0.03); font-weight: 900; white-space: nowrap; pointer-events: none; z-index: 1;">
                    MOLHAM CENTER
                </div>

                <div style="text-align: center; margin-top: 5mm; margin-bottom: 18mm; position: relative; z-index: 5;">
                    <div style="font-size: 26px; font-weight: 900; color: #1e3a8a; text-shadow: 1px 1px 2px rgba(0,0,0,0.1);">مركز ملهم التعليمي</div>
                    <div style="font-size: 12px; font-weight: bold; color: #d4af37; letter-spacing: 3px; margin-top: -5px;">MOLHAM EDUCATIONAL CENTER</div>
                    <div style="display: flex; align-items: center; justify-content: center; margin-top: 8px;">
                        <div style="height: 1px; width: 30mm; background: linear-gradient(to left, transparent, #1e3a8a);"></div>
                        <div style="width: 8px; height: 8px; background: #d4af37; transform: rotate(45deg); margin: 0 10px;"></div>
                        <div style="height: 1px; width: 30mm; background: linear-gradient(to right, transparent, #1e3a8a);"></div>
                    </div>
                </div>

                <div style="position: relative; margin-bottom: 25px; z-index: 15; display: flex; justify-content: flex-start;">
                    <div style="background: #1e3a8a; color: white; padding: 12px 20px 12px 35px; border-radius: 50px 0 0 50px; margin-right: -6.5mm; display: inline-block; min-width: 75%; box-shadow: 3px 3px 10px rgba(0,0,0,0.1); border-left: 3px solid #d4af37;">
                        <span style="font-size: 17px; opacity: 0.9; display: block; color: #d4af37; font-weight: bold;">الطالب المتميز</span>
                        <span style="font-size: 19px; font-weight: 900;">${studentName}</span>
                    </div>
                </div>

                <table style="width: 100%; border-collapse: collapse; font-size: 12px; position: relative; z-index: 5; background: white;">
                    <thead>
                        <tr style="background: #f8fafc;">
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">اليوم</th>
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">الموعد</th>
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">المادة والمدرس</th>
                            <th style="padding: 10px; border-bottom: 2px solid #1e3a8a; color: #1e3a8a; text-align: center;">القاعة</th>
                        </tr>
                    </thead>
                    <tbody>`;

            groupedByStudent[studentName].forEach(row => {
                cardsHtml += `
                    <tr style="border-bottom: 1px solid #f1f5f9;">
                        <td style="padding: 10px; text-align: center; font-weight: bold; color: #334155;">${row.session_day}</td>
                        <td style="padding: 10px; text-align: center; font-size: 10px; color: #475569;">
                            ${row.start_time.substring(0,5)} <br> ${row.end_time.substring(0,5)}
                        </td>
                        <td style="padding: 10px; text-align: center;">
                            <div style="font-weight: 800; color: #1e293b;">${row.course_name}</div>
                            <div style="color: #d97706; font-size: 10px; font-weight: bold; margin-top: 2px;">أ. ${row.teacher_full_name || ''}</div>
                        </td>
                        <td style="padding: 10px; text-align: center;">
                            <span style="border: 1px solid #2563eb; color: #2563eb; padding: 2px 8px; border-radius: 4px; font-size: 9px; font-weight: bold; background: white;">
                                ${row.room_name}
                            </span>
                        </td>
                    </tr>`;
            });

            cardsHtml += `
                    </tbody>
                </table>

                <div style="margin-top: 20px; text-align: center; position: relative; z-index: 5;">
                    <div style="font-size: 13px; color: #1e3a8a; font-weight: 900; margin-bottom: 5px;">
                        <span> للإستفسار و التواصل</span>: 0567950009
                    </div>
                    <div style="font-size: 9px; color: #344f75ff; letter-spacing: 1px;">
                        MOLHAM EDUCATIONAL CENTER 
                    </div>
                </div>
            </div>`;
        });
        
        element.innerHTML = cardsHtml;

        // استنساخ إعدادات المدرسين (نسخ لصق)
        const opt = {
            margin: 0,
            filename: `بطاقات_طلاب_مركز_ملهم.pdf`,
            image: { type: 'jpeg', quality: 1 },
            html2canvas: { 
                scale: 2.5, 
                useCORS: true, 
                letterRendering: true,
                backgroundColor: '#ffffff'
            },
            jsPDF: { unit: 'mm', format: 'a6', orientation: 'portrait' }
        };

        Swal.fire({
            title: 'جاري صب الإبداع...',
            html: 'يتم الآن توليد <b>' + studentNames.length + '</b> بطاقة طلاب',
            allowOutsideClick: false,
            didOpen: () => { Swal.showLoading(); }
        });

        // أهم حركة: تصفير السكرول قبل الرندر
        window.scrollTo(0, 0);

        setTimeout(() => {
            html2pdf().set(opt).from(element).save().then(() => {
                Swal.fire({ icon: 'success', title: 'تم التحميل!', text: 'الملف جاهز الآن بـ ' + studentNames.length + ' صفحات.', timer: 2000 });
            });
        }, 1000); // زيادة الوقت شوي للتأكد إن كل شي تمام

    } catch (err) {
        console.error(err);
        Swal.fire('خطأ', 'فشل النظام في التوليد!', 'error');
    }
}

async function generateAttendanceReport() {
    try {
        // 1. جلب قائمة الدورات للـ Pop-up
        const res = await fetch('/api/courses-list');
        const courses = await res.json();

        const options = {};
        courses.forEach(c => { options[c.id] = c.course_name; });

        // 2. إظهار نافذة الاختيار (SweetAlert)
        const { value: ofrId } = await Swal.fire({
            title: 'اختر الدورة التدريبية',
            input: 'select',
            inputOptions: options,
            inputPlaceholder: 'اختر المساق من هنا...',
            showCancelButton: true,
            confirmButtonText: 'توليد الكشف الاحترافي',
            cancelButtonText: 'إلغاء',
            confirmButtonColor: '#1e3a8a'
        });

        if (ofrId) {
            Swal.fire({ title: 'جاري تحضير البيانات...', didOpen: () => Swal.showLoading() });
            
            // 3. جلب بيانات الدورة المختارة
            const response = await fetch(`/api/reports/attendance-data/${ofrId}`);
            if (!response.ok) throw new Error('حدث خطأ في جلب البيانات');
            
            const data = await response.json();
            
            // 4. استدعاء فن الطباعة
            printAttendanceSheet(data.courseInfo, data.students);
            Swal.close();
        }
    } catch (err) {
        console.error(err);
        Swal.fire('خطأ', 'تعذر جلب البيانات: ' + err.message, 'error');
    }
}

function printAttendanceSheet(info, students) {
    const list = students || [];
    const course = info || {};

    // 1. حساب التواريخ تلقائياً
    const now = new Date();
    const currentMonth = now.getMonth(); 
    const currentYear = now.getFullYear();
    const dayMap = { 'الأحد': 0, 'الإثنين': 1, 'الإثنين': 1, 'الثلاثاء': 2, 'الأربعاء': 3, 'الخميس': 4, 'الجمعة': 5, 'السبت': 6 };
    const targetDays = [];
    if (course.days) {
        Object.keys(dayMap).forEach(d => { if (course.days.includes(d)) targetDays.push(dayMap[d]); });
    }

    const monthDates = [];
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
        const dateObj = new Date(currentYear, currentMonth, d);
        if (targetDays.includes(dateObj.getDay())) {
            monthDates.push({
                dayName: dateObj.toLocaleDateString('ar-EG', { weekday: 'short' }).replace('،', ''),
                dateStr: `${d}/${currentMonth + 1}`
            });
        }
    }

    // تحديد إذا كانت الدورة مختلطة لإظهار عمود الجنس
    const isMixed = course.gender_type === 'مختلط';

    const printContent = `
        <html>
        <head>
            <title>كشف حضور - ${course.course_name}</title>
            <style>
                @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
                @page { size: A4; margin: 0; }
                
                body { direction: rtl; font-family: 'Cairo', sans-serif; margin: 0; padding: 0; background: white; color: #000; }
                .a4-container { width: 210mm; padding: 5mm 10mm; box-sizing: border-box; }

                /* الترويسة */
                .header-table { width: 100%; border-bottom: 3px solid #1e3a8a; margin-bottom: 8px; padding-top: 5mm; }
                .header-text-en { text-align: left; font-size: 11px; width: 35%; }
                .header-text-ar { text-align: right; font-size: 12px; width: 35%; }
                .logo-box { border: 3px solid #1e3a8a; width: 50px; height: 50px; margin: auto; display: flex; align-items: center; justify-content: center; font-size: 30px; font-weight: 900; color: #1e3a8a; }

                /* جدول المعلومات - توزيع المساحات الجديد */
                .info-table { width: 100%; border-collapse: collapse; margin-bottom: 12px; border: 1.5px solid #000; table-layout: fixed; }
                .info-table td { border: 1px solid #000; padding: 5px 8px; font-size: 12px; overflow: hidden; white-space: nowrap; }
                .label { font-weight: 900; background: #f0f4f8 !important; -webkit-print-color-adjust: exact; }
                .value { font-weight: 600; color: #1e3a8a; }

                /* تحديد العروض بدقة */
                .col-small { width: 10%; }
                .col-medium { width: 20%; }
                .col-large { width: 40%; }

                /* الجدول الرئيسي */
                .main-table { width: 100%; border-collapse: collapse; table-layout: fixed; border: 2px solid #000; }
                .main-table th { border: 1.5px solid #000; background: #1e3a8a !important; color: white !important; font-size: 10px; height: 45px; -webkit-print-color-adjust: exact; }
                .main-table td { border: 1px solid #000; text-align: center; height: 32px; font-size: 11px; }
                .student-row:nth-child(even) { background-color: #f2f5f9 !important; -webkit-print-color-adjust: exact; }
                

                /* تنسيق خاص للشعار لضبط حجمه */
                .center-logo {
                    max-width: 100%; /* يضمن عدم خروج الشعار عن الخلية */
                    height: auto; /* يحافظ على تناسب الطول والعرض */
                    width: 80px; /* جرب هذا الحجم أولاً، يمكنك زيادته أو نقصانه */
                }

                /* تنسيق خلية الشعار */
                .logo-cell {
                    text-align: center;
                    width: 100px; /* عرض الخلية التي تحتوي الشعار */
                    height: 60px; /* ارتفاع ثابت لضمان التناسق */
                    vertical-align: middle;
                }
                .day-header { font-weight: 700; font-size: 10px; display: block; }
                .date-header { font-weight: 400; font-size: 9px; display: block; margin-top: 2px; border-top: 0.5px solid rgba(255,255,255,0.5); }
                
                .footer { margin-top: 15px; display: flex; justify-content: space-between; font-size: 12px; font-weight: 700; }
            </style>
        </head>
        <body>
            <div class="a4-container">
                <table class="header-table">
                    <tr>
                        <td class="header-text-en"><strong>Mulhem Education Center</strong><br>Khan Younis – Elmawasi<br>Mob: 0567950009</td>
                        <td class="logo-cell">
                            <img src="../images/logo.PNG" alt="شعار المركز" class="center-logo">
                        </td> 
                        <td class="header-text-ar"><strong>مركز ملهم التعليمي</strong><br>خانيونس – المواصي – شارع (5)<br>موبايل: 0567950009</td>
                    </tr>
                </table>

                <table class="info-table">
                    <tr>
                        <td class="label" style="width:10%">المادة:</td>
                        <td class="value" style="width:25%">${course.course_name || ''}</td>
                        <td class="label" style="width:10%">المدرس:</td>
                        <td class="value" style="width:55%">${course.teacher_name || ''}</td>
                    </tr>
                    <tr>
                        <td class="label">الجوال:</td>
                        <td class="value" style="width:18%">${course.teacher_phone || ''}</td>
                        <td class="label">المواعيد:</td>
                        <td class="value">${course.days || ''} (${course.time || ''})</td>
                        <td class="label" style="width:8%">القاعة:</td>
                        <td class="value" style="width:7%">${course.room || ''}</td>
                        <td class="label" style="width:8%">النوع:</td>
                        <td class="value" style="width:10%">${course.gender_type || ''}</td>
                    </tr>
                </table>

                <table class="main-table">
                    <thead>
                        <tr>
                            <th style="width: 25px;">م</th>
                            <th style="width: 170px;">اسم الطالب</th>
                            ${isMixed ? '<th style="width: 45px;">الجنس</th>' : ''}
                            <th style="width: 90px;">الجوال</th>
                            ${monthDates.map(d => `<th><span class="day-header">${d.dayName}</span><span class="date-header">${d.dateStr}</span></th>`).join('')}
                        </tr>
                    </thead>
                    <tbody>
                        ${list.map((st, i) => `
                            <tr class="student-row">
                                <td>${i + 1}</td>
                                <td style="text-align: right; padding-right: 8px; font-weight: 700;">${st.student_full_name}</td>
                                ${isMixed ? `<td>${st.gender || ''}</td>` : ''}
                                <td>${st.phone || ''}</td>
                                ${monthDates.map(() => `<td></td>`).join('')}
                            </tr>
                        `).join('')}
                        ${[1, 2].map((_, i) => `
                            <tr class="student-row">
                                <td>${list.length + i + 1}</td>
                                <td></td>
                                ${isMixed ? `<td></td>` : ''}
                                <td></td>
                                ${monthDates.map(() => `<td></td>`).join('')}
                            </tr>
                        `).join('')}
                    </tbody>
                </table>

                <div class="footer">
                    <span>توقيع المدرس: ..........................</span>
                    <span>توقيع الإدارة: ..........................</span>
                    <span>كشف شهر: ${currentMonth + 1} / ${currentYear}</span>
                </div>
            </div>
            <script>
                window.onload = function() {
                    window.print();
                    setTimeout(() => window.close(), 500);
                };
            <\/script>
        </body>
        </html>
    `;

    const printWindow = window.open('', '_blank');
    printWindow.document.write(printContent);
    printWindow.document.close();
}

async function broadcastToTeachers() {
    const messageInput = document.getElementById('whatsappMsg');
    const sendBtn = document.getElementById('sendBtn');

    // Console error in English
    if (!messageInput || !sendBtn) {
        console.error("Error: Element with id='whatsappMsg' or id='sendBtn' not found in the DOM.");
        return;
    }

    const messageText = messageInput.value;

    // SweetAlert for empty message validation
    if (!messageText.trim()) {
        Swal.fire({
            icon: 'warning',
            title: 'Empty Message',
            text: 'Please write the message content first!',
            confirmButtonColor: '#3085d6'
        });
        return;
    }

    const originalText = sendBtn.innerHTML; 
    sendBtn.disabled = true;
    sendBtn.innerText = "Processing..."; // Changed to English for consistency

    try {
        console.log("Attempting to send bulk messages...");
        const response = await fetch('http://localhost:3000/send-teachers-bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messageTemplate: messageText })
        });

        const result = await response.json();
        
        if (result.success) {
            console.log("Success: Bulk messaging initiated.");
            // SweetAlert for Success
            Swal.fire({
                icon: 'success',
                title: 'Sent Successfully',
                text: 'Messages are now being sent to all teachers!',
                timer: 3000,
                showConfirmButton: false
            });
            messageInput.value = ""; 
        } else {
            console.error("Server Error: " + result.message);
            // SweetAlert for Server Error
            Swal.fire({
                icon: 'error',
                title: 'Failed',
                text: 'Error: ' + result.message
            });
        }
    } catch (error) {
        console.error("Network Error: Connection to server failed.");
        // SweetAlert for Network Error
        Swal.fire({
            icon: 'error',
            title: 'Connection Error',
            text: 'Could not reach the server. Please ensure server.js is running.'
        });
    } finally {
        sendBtn.disabled = false;
        sendBtn.innerHTML = originalText; 
    }
}

async function broadcastToStudents() {
    const messageInput = document.getElementById('whatsappMsg');
    const sendBtn = document.getElementById('sendBtnStudents'); // تأكد من الـ ID في الـ HTML

    if (!messageInput || !sendBtn) {
        console.error("Critical Error: 'whatsappMsg' or 'sendBtnStudents' missing in DOM.");
        return;
    }

    const messageText = messageInput.value;

    // SweetAlert for validation
    if (!messageText.trim()) {
        Swal.fire({
            icon: 'warning',
            title: 'Empty Message',
            text: 'Please write the message you want to send to students.',
            confirmButtonColor: '#25D366'
        });
        return;
    }

    const originalText = sendBtn.innerHTML;
    sendBtn.disabled = true;
    sendBtn.innerText = "Sending...";

    try {
        console.log("Initiating bulk message to students...");
        const response = await fetch('http://localhost:3000/send-students-bulk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ messageTemplate: messageText })
        });

        const result = await response.json();

        if (result.success) {
            console.log("Success: Student broadcast started.");
            Swal.fire({
                icon: 'success',
                title: 'Operation Successful',
                text: 'Messages are being dispatched to all students! 🚀',
                timer: 3000,
                showConfirmButton: false
            });
            messageInput.value = ""; 
        } else {
            console.error("Server Response Error:", result.message);
            Swal.fire({
                icon: 'error',
                title: 'Server Error',
                text: result.message
            });
        }
    } catch (error) {
        console.error("Connection Failed:", error);
        Swal.fire({
            icon: 'error',
            title: 'Connection Lost',
            text: 'Ensure server.js is running and try again.'
        });
    } finally {
        sendBtn.disabled = false;
        sendBtn.innerHTML = originalText;
    }
}

// تحميل العروض (المواد) عند فتح الصفحة
async function loadOfferings() {
    try {
        const response = await fetch('http://localhost:3000/get-offerings');
        const offerings = await response.json();
        const select = document.getElementById('courseSelect');
        
        if (!select) return;

        offerings.forEach(off => {
            const option = document.createElement('option');
            option.value = off.ofr_id; // UUID الخاص بالعرض
            option.textContent = `${off.crs_title} - (Teacher: ${off.tch_first_name} ${off.tch_family_name})`;
            select.appendChild(option);
        });
        console.log("Offerings loaded successfully.");
    } catch (error) {
        console.error("Failed to load offerings dropdown:", error);
    }
}

// دالة الإرسال لطلاب المادة
async function sendToCourse() {
    const offeringId = document.getElementById('courseSelect').value;
    const messageInput = document.getElementById('whatsappMsg');
    const messageText = messageInput.value;

    if (!offeringId) {
        Swal.fire({ icon: 'warning', title: 'Selection Required', text: 'Please select a course offering first!' });
        return;
    }

    if (!messageText.trim()) {
        Swal.fire({ icon: 'warning', title: 'Empty Message', text: 'Please enter the message content.' });
        return;
    }

    // Confirmation Dialog
    const confirm = await Swal.fire({
        title: 'Are you sure?',
        text: "You are about to send messages to all students enrolled in this offering.",
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Yes, Send Now',
        cancelButtonText: 'Cancel'
    });

    if (!confirm.isConfirmed) return;

    try {
        Swal.fire({ 
            title: 'Sending Messages...', 
            text: 'Please wait while we process the queue.',
            allowOutsideClick: false, 
            didOpen: () => Swal.showLoading() 
        });

        const response = await fetch('http://localhost:3000/send-to-offering', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ offeringId: offeringId, messageTemplate: messageText })
        });

        const result = await response.json();
        if (result.success) {
            Swal.fire({ icon: 'success', title: 'Completed', text: 'All messages dispatched successfully! 🚀', timer: 3000 });
            messageInput.value = "";
        } else {
            Swal.fire({ icon: 'error', title: 'Server Error', text: result.message });
        }
    } catch (error) {
        console.error("Fetch error:", error);
        Swal.fire({ icon: 'error', title: 'Connection Failed', text: 'Server is unreachable.' });
    }
}

const sidebar = document.getElementById('sidebar');
const brandLogo = document.getElementById('brandLogo');
const mainContent = document.querySelector('.main-content');

brandLogo.addEventListener('click', () => {
    sidebar.classList.toggle('collapsed');
    mainContent.classList.toggle('expanded');
});


// تشغيل التحميل التلقائي
document.addEventListener('DOMContentLoaded', loadOfferings);