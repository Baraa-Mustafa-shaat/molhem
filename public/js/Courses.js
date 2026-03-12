const API_BASE_URL = 'http://localhost:3000/api';
let teacherScheduleData = null;
let teacherExistingWeeklyMinutes = 0;

document.addEventListener('DOMContentLoaded', () => {
    fetchStats();
    fetchPendingOfferings();
    fetchActiveOfferings();
    loadDropdowns();
    setupSearch();
    setupSidebarToggle();
    fetchFinishedOfferings();
    setupRoomAlert();
});

function setupSidebarToggle() {
    const brandLogo = document.getElementById('brandLogo');
    if (brandLogo) {
        brandLogo.addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('collapsed');
            document.getElementById('mainContent').classList.toggle('expanded');
        });
    }
}


async function fetchStats() {
    try {
        const response = await fetch(`${API_BASE_URL}/admin/stats`);
        const data = await response.json();
        const activeEl = document.getElementById('activeCoursesCount');
        const pendingEl = document.getElementById('pendingCoursesCount');
        const occupancyEl = document.getElementById('occupancyRateDisplay');
        if (activeEl) activeEl.innerText = data.active_count || 0;
        if (pendingEl) pendingEl.innerText = data.pending_count || 0;
        if (occupancyEl) occupancyEl.innerText = (data.occupancy_rate || 0) + '%';
    } catch (e) { console.error(e); }
}

async function fetchPendingOfferings() {
    try {
        const response = await fetch(`${API_BASE_URL}/offerings/pending`);
        const data = await response.json();
        const tbody = document.getElementById('pendingSubjectsBody');
        if (!tbody) return;
        tbody.innerHTML = '';
        data.forEach(item => {
            const unitPrice = parseFloat(item.crs_default_price || 0);
            const total = parseInt(item.total_count || 0);
            const males = parseInt(item.male_count || 0);
            const females = parseInt(item.female_count || 0);
            const suggestedTotal = (unitPrice * total).toFixed(0);
            let genderVisual = "";
            if (total > 0) {
                genderVisual = `<div class="d-flex justify-content-center align-items-center gap-3 mt-2">`;
                if (males > 0) genderVisual += `<div class="d-flex align-items-center" style="color: #007bff;"><i class="fa-solid fa-mars fa-xl"></i><span class="ms-1 fw-bold">${males}</span></div>`;
                if (females > 0) genderVisual += `<div class="d-flex align-items-center" style="color: #e83e8c;"><i class="fa-solid fa-venus fa-xl"></i><span class="ms-1 fw-bold">${females}</span></div>`;
                genderVisual += `</div>`;
            } else { genderVisual = `<div class="text-muted small">بانتظار مسجلين</div>`; }
            let rowColor = total > 0 ? (males > 0 && females === 0 ? "#007bff" : (females > 0 && males === 0 ? "#e83e8c" : "#ffc107")) : "#eee";
            const regDate = item.first_reg_date ? new Date(item.first_reg_date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }) : 'جديد اليوم';
            tbody.innerHTML += `
                <tr style="border-right: 5px solid ${rowColor}">
                    <td><div class="fw-bold text-dark fs-6">${item.crs_title}</div><div class="small text-muted mt-1"><i class="fa-regular fa-calendar-check text-info"></i> أول تسجيل: ${regDate}</div></td>
                    <td class="text-center"><div class="fw-900 fs-2 text-dark" style="line-height: 1;">${total}</div>${genderVisual}</td>
                    <td class="text-center"><div class="text-success fw-bold fs-5">${suggestedTotal} ₪</div><small class="text-secondary">${unitPrice} ₪ / طالب</small></td>
                    <td class="text-center"><button class="btn btn-sm btn-warning fw-bold px-4 rounded-pill shadow-sm" onclick="openActivationModal('${item.ofr_id}', '${item.crs_title}')">توجيه لمدرس</button></td>
                </tr>`;
        });
    } catch (e) { console.error(e); }
}

async function fetchActiveOfferings() {
    try {
        const response = await fetch(`${API_BASE_URL}/active-offerings-list`);
        const data = await response.json();
        const tbody = document.getElementById('offeringsTableBody');
        
        if (!tbody || !Array.isArray(data)) return;
        
        tbody.innerHTML = '';
        data.forEach((item, index) => {
            // --- المنطق الجديد لزر الدمج والفصل ---
            let genderActionBtn = '';
            let genderBadge = '';

            if (item.ofr_target_gender === 'Mix') {
                // الحالة: مدموجة -> نعرض زر الفصل
                genderBadge = `<span class="badge bg-secondary-subtle text-secondary ms-1" style="font-size: 10px;">مختلط</span>`;
                genderActionBtn = `
                    <button class="btn-action" style="color: #6f42c1; border-color: #6f42c1;" 
                            onclick="handleSplitGroup('${item.ofr_id}', '${item.crs_title}')" title="فصل المجموعة إلى (ذكر/أنثى)">
                        <i class="fas fa-arrows-alt-h"></i>
                    </button>`;
            } else {
                // الحالة: جنس واحد -> نعرض زر الدمج
                const isMale = item.ofr_target_gender === 'M';
                genderBadge = `<span class="badge ${isMale ? 'bg-info-subtle text-info' : 'bg-danger-subtle text-danger'} ms-1" style="font-size: 10px;">
                                ${isMale ? 'ذكور' : 'إناث'}</span>`;
                
                const targetText = isMale ? 'الإناث' : 'الذكور';
                genderActionBtn = `
                    <button class="btn-action" style="color: #0dcaf0; border-color: #0dcaf0;" 
                            onclick="handleMergeGroup('${item.ofr_id}', '${item.crs_id}', '${item.tch_id}', '${item.ofr_target_gender}')" 
                            title="دمج مع مجموعة ${targetText}">
                        <i class="fas fa-object-group"></i>
                    </button>`;
            }

            tbody.innerHTML += `
                <tr class="align-middle">
                    <td class="text-center fw-bold text-muted" style="width: 50px;">${index + 1}</td>
                    <td>
                        <div class="fw-bold text-dark fs-6">${item.crs_title} ${genderBadge}</div>
                        <div class="d-flex align-items-center mt-1">
                            <span class="badge bg-primary-subtle text-primary px-2 py-1" style="font-size: 10px;">
                                <i class="fas fa-signal me-1"></i>جارٍ التدريس
                            </span>
                        </div>
                    </td>
                    <td>
                        <div class="d-flex align-items-center">
                            <div class="avatar-sm me-2 bg-info-subtle text-info rounded-circle d-flex align-items-center justify-content-center" style="width:32px; height:32px;">
                                <i class="fas fa-user-tie"></i>
                            </div>
                            <span class="fw-600 text-secondary">${item.teacher_name}</span>
                        </div>
                    </td>
                    <td>
                        <div class="schedule-item">
                            <i class="far fa-clock me-2 text-primary"></i>
                            <span>${item.schedule}</span>
                        </div>
                    </td>
                    <td class="text-center">
                        <span class="text-dark fw-bold"><i class="fas fa-door-open me-1 text-muted"></i> ${item.rom_name}</span>
                    </td>
                    <td class="text-center">
                        <div class="action-btn-group d-flex justify-content-center gap-1">
                            <button class="btn-action btn-view" onclick="viewOfferingDetails('${item.ofr_id}')" title="عرض الطلاب">
                                <i class="fas fa-users"></i>
                            </button>
                            
                            <button class="btn-action btn-edit" onclick="openEditModal('${item.ofr_id}', '${item.crs_title}')">
                                <i class="fas fa-pen"></i>
                            </button>

                            ${genderActionBtn}

                            <button class="btn-action btn-finish" onclick="confirmFinish('${item.ofr_id}', '${item.crs_title}')" title="إنهاء وأرشفة">
                                <i class="fas fa-check-double"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
        });
    } catch (error) { 
        console.error("Error fetching active offerings:", error); 
    }
}

async function openEditModal(ofrId, title) {
    const modalElement = document.getElementById('addOfferingModal');
    modalElement.querySelector('.modal-title').innerText = `تعديل المساق: ${title || ''}`;
    document.getElementById('currentOfrId').value = ofrId;
    document.getElementById('ofrCourseTitleDisplay').value = title || "غير محدد";

    const scheduleContainer = document.getElementById('scheduleContainer');
    const teacherSelect = document.getElementById('ofrTeacherSelect');
    const dateInput = document.getElementById('ofrStartDate');

    scheduleContainer.innerHTML = '<div class="text-center p-3">جاري جلب البيانات...</div>';

    try {
        const detailsRes = await fetch(`${API_BASE_URL}/offerings/${ofrId}/details`);
        const details = await detailsRes.json();

        // --- حل مشكلة تاريخ البدء ---
        // نستخدم الحقل القادم من جدول الـ offerings مباشرة (تأكد أن اسمه في السيرفر start_date)
        if (details.info.start_date && dateInput) {
            dateInput.value = details.info.start_date.split('T')[0];
            dateInput.readOnly = true; 
            dateInput.style.backgroundColor = "#e9ecef";
        }

        // جلب جدول المدرس الحالي
        const teacherRes = await fetch(`${API_BASE_URL}/teachers/${details.info.tch_id}/full-schedule`);
        teacherScheduleData = await teacherRes.json(); 

        // تعبئة المدرسين
        const teachersRes = await fetch(`${API_BASE_URL}/offerings/${ofrId}/qualified-teachers`);
        const teachers = await teachersRes.json();
        teacherSelect.innerHTML = teachers.map(t => 
            `<option value="${t.tch_id}" ${t.tch_id == details.info.tch_id ? 'selected' : ''}>
                ${t.tch_first_name} ${t.tch_family_name}
            </option>`
        ).join('');

        const roomSelect = document.getElementById('ofrRoomSelect');
        if (roomSelect) roomSelect.value = details.info.rom_id;

        // --- حل مشكلة المواعيد المتعددة "الضاربة" ---
        scheduleContainer.innerHTML = ''; 
        if (details.schedules && details.schedules.length > 0) {
            details.schedules.forEach(sch => {
                // 1. تنظيف الوقت: تحويل "09:00:00" إلى "09:00"
                let cleanTime = sch.start_time;
                if (cleanTime && cleanTime.includes(':')) {
                    const parts = cleanTime.split(':');
                    cleanTime = `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
                }

                // 2. التأكد من أن المدة رقم صحيح (Duration)
                let dur = parseInt(sch.duration) || 60;

                // 3. إضافة الصف
                addNewScheduleRow(sch.sch_day_of_week, dur, cleanTime, true);
            });
        }

        // تحديث الحسبة النهائية
        setTimeout(() => {
            if (typeof updateSummary === "function") updateSummary();
        }, 400); // زيادة الوقت قليلاً لضمان رسم كل الصفوف

    } catch (error) {
        console.error("Error:", error);
        Swal.fire('خطأ', 'تعذر تحميل البيانات', 'error');
    }

    bootstrap.Modal.getOrCreateInstance(modalElement).show();
}

async function handleMergeGroup(ofrId, crsId, tchId, currentGender) {
    const targetGender = currentGender === 'M' ? 'F' : 'M';
    const targetLabel = targetGender === 'M' ? 'الذكور' : 'الإناث';

    try {
        // 1. طلب تأكيد من المستخدم
        const result = await Swal.fire({
            title: 'هل تريد دمج المجموعات؟',
            text: `سيتم دمج هذه المجموعة مع مجموعة ${targetLabel} لنفس المدرس والمادة لتصبح مجموعة مختلطة (Mix).`,
            icon: 'question',
            showCancelButton: true,
            confirmButtonColor: '#0dcaf0',
            cancelButtonColor: '#6e7881',
            confirmButtonText: 'نعم، ادمجهم الآن',
            cancelButtonText: 'إلغاء'
        });

        if (result.isConfirmed) {
            Swal.fire({ title: 'جاري عملية الدمج...', didOpen: () => Swal.showLoading() });

            // 2. إرسال الطلب للسيرفر
            const response = await fetch(`${API_BASE_URL}/offerings/merge`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    sourceOfrId: ofrId, 
                    crsId: crsId, 
                    tchId: tchId, 
                    currentGender: currentGender 
                })
            });

            const resData = await response.json();
            if (resData.success) {
                await Swal.fire('تم الدمج!', 'أصبحت المجموعة الآن مختلطة وتم نقل جميع الطلاب.', 'success');
                fetchActiveOfferings(); // تحديث الجدول
            } else {
                throw new Error(resData.message || 'تعذر العثور على مجموعة مقابلة للدمج');
            }
        }
    } catch (error) {
        Swal.fire('خطأ', error.message, 'error');
    }
}

async function handleSplitGroup(ofrId, crsTitle) {
    try {
        // 1. جلب قائمة القاعات المتاحة أولاً لتعبئة الخيارات
        const roomsRes = await fetch(`${API_BASE_URL}/rooms`);
        const rooms = await roomsRes.json();
        const roomOptions = rooms.map(r => `<option value="${r.rom_id}">${r.rom_name} (سعة ${r.rom_capacity})</option>`).join('');

        // 2. عرض نافذة إدخال بيانات المجموعة الجديدة
        const { value: formValues } = await Swal.fire({
            title: `فصل مجموعة: ${crsTitle}`,
            html: `
                <div class="text-start p-2">
                    <p class="small text-muted">سيتم نقل الطالبات لمجموعة جديدة، والطلاب سيبقون في الحالية.</p>
                    <label class="form-label fw-bold">اختر القاعة للمجموعة الجديدة:</label>
                    <select id="split_room" class="form-select mb-3">${roomOptions}</select>
                    
                    <label class="form-label fw-bold">وقت البدء للمجموعة الجديدة:</label>
                    <input type="time" id="split_time" class="form-control mb-3">

                    <label class="form-label fw-bold">يوم الدوام (اختياري):</label>
                    <input type="text" id="split_day" class="form-control" placeholder="مثلاً: السبت والإثنين">
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'تأكيد عملية الفصل',
            confirmButtonColor: '#6f42c1',
            preConfirm: () => {
                const rom_id = document.getElementById('split_room').value;
                const start_time = document.getElementById('split_time').value;
                if (!rom_id || !start_time) {
                    Swal.showValidationMessage('يرجى اختيار القاعة والوقت');
                }
                return { rom_id, start_time, day: document.getElementById('split_day').value };
            }
        });

        if (formValues) {
            Swal.fire({ title: 'جاري توزيع الطلاب...', didOpen: () => Swal.showLoading() });

            // 3. إرسال طلب الفصل للسيرفر
            const response = await fetch(`${API_BASE_URL}/offerings/split`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    originalOfrId: ofrId,
                    newRoomId: formValues.rom_id,
                    newStartTime: formValues.start_time,
                    newDay: formValues.day
                })
            });

            const resData = await response.json();
            if (resData.success) {
                await Swal.fire('تم الفصل!', 'تم إنشاء مجموعة جديدة بنجاح ونقل الطالبات إليها.', 'success');
                fetchActiveOfferings(); 
            } else {
                throw new Error(resData.message);
            }
        }
    } catch (error) {
        Swal.fire('خطأ', 'فشلت عملية الفصل: ' + error.message, 'error');
    }
}


async function confirmFinish(ofrId, title) {
    const result = await Swal.fire({
        title: 'هل انتهى هذا المساق؟',
        text: `سيتم نقل "${title}" إلى سجل الدورات المنتهية ولن تظهر في الجدول النشط.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'نعم، أرشفة الآن',
        cancelButtonText: 'إلغاء',
        confirmButtonColor: '#10b981'
    });

    if (result.isConfirmed) {
        try {
            const response = await fetch(`${API_BASE_URL}/offerings/${ofrId}/status`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: 'finished' })
            });

            if (response.ok) {
                Swal.fire('تم بنجاح', 'انتقلت الدورة للأرشيف', 'success');
                fetchActiveOfferings();
                fetchStats();
            }
        } catch (e) { console.error(e); }
    }
}

async function confirmQuickAdd(stdId, stdName, price) {
    const ofrId = document.getElementById('currentOfrIdForStudents').value;
    
    // تأكدنا أن السعر رقم صحيح
    const finalPrice = parseFloat(price) || 0;

    const confirm = await Swal.fire({
        title: `تسجيل الطالب: ${stdName}`,
        html: `
            <div class="text-start">
                <p>هل تريد تسجيل الطالب في هذا المساق؟</p>
                <ul class="list-group">
                    <li class="list-group-item d-flex justify-content-between align-items-center">
                        سعر الدورة الشهري
                        <span class="badge bg-primary rounded-pill">${finalPrice} ₪</span>
                    </li>
                </ul>
                <p class="mt-3 text-danger small"><i class="fas fa-info-circle"></i> سيتم إنشاء مطالبة مالية بهذا المبلغ فوراً.</p>
            </div>
        `,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'نعم، تسجيل وإنشاء مطالبة',
        cancelButtonText: 'إلغاء',
        confirmButtonColor: '#28c76f'
    });

    if (confirm.isConfirmed) {
        executeEnrollment(stdId, ofrId, finalPrice);
    }
}

// 1. دالة جلب وعرض الطلاب (مع كشف المديونية الصحيح)
async function loadCurrentStudents(ofrId) {
    try {
        const response = await fetch(`${API_BASE_URL}/offerings/${ofrId}/students`);
        const students = await response.json();
        
        const tbody = document.getElementById('enrolledStudentsBody');
        const countBadge = document.getElementById('studentCountBadge');
        
        if (!tbody) return;

        tbody.innerHTML = '';

        // تحديث عداد الطلاب في الهيدر
        const totalCount = Array.isArray(students) ? students.length : 0;
        if (countBadge) countBadge.innerText = totalCount;

        if (totalCount === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-3">لا يوجد طلاب مسجلين حالياً</td></tr>';
            return;
        }

        students.forEach((s, index) => {
            const name = s.std_name || s.full_name || "اسم غير متوفر";
            
            // حساب الرصيد بدقة (الأولوية للحقل القادم من السيرفر)
            let balance = 0;
            if (s.remaining_debt !== undefined && s.remaining_debt !== null) {
                balance = parseFloat(s.remaining_debt);
            } else {
                // احتياط في حال لم يرسل السيرفر remaining_debt
                const total = parseFloat(s.total_price || s.price || 0);
                const paid = parseFloat(s.paid_amount || s.paid || 0);
                balance = total - paid;
            }
            
            const enrId = s.enr_id || s.id;

            // تحديد حالة الدفع (خالص / مديون)
            const statusBadge = balance <= 0.5 
                ? '<span class="badge bg-success-subtle text-success border border-success px-3">خالص</span>' 
                : `<span class="badge bg-danger-subtle text-danger border border-danger px-3">متبقي: ${balance.toFixed(0)} ₪</span>`;

            tbody.innerHTML += `
                <tr>
                    <td class="text-center text-muted fw-bold">${index + 1}</td>
                    <td class="fw-bold text-dark">${name}</td>
                    <td class="text-center">${statusBadge}</td>
                    <td class="text-center">
                        <button class="btn btn-sm btn-outline-danger border-0" onclick="removeStudentFromCourse('${enrId}', ${balance})">
                            <i class="fas fa-user-minus"></i>
                        </button>
                    </td>
                </tr>`;
        });
    } catch (e) { console.error("Load Students Error:", e); }
}

// 2. دالة الحذف (مع التحذيرات المتدرجة)
async function removeStudentFromCourse(enrId, balance) {
    let proceedWithDelete = false;
    let useForce = false;

    // السيناريو 1: الطالب عليه ديون
    if (balance > 0.5) { 
        const firstWarning = await Swal.fire({
            title: 'تنبيه: ذمة مالية!',
            text: `هذا الطالب متبقي عليه مبلغ (${balance} ₪). هل تريد حذفه؟`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'متابعة',
            cancelButtonText: 'إلغاء',
            confirmButtonColor: '#ff9f43'
        });

        if (firstWarning.isConfirmed) {
            const secondWarning = await Swal.fire({
                title: 'حذف الديون والمطالبة؟',
                html: `<div class="text-danger fw-bold">تحذير:</div> سيتم شطب الدين نهائياً.`,
                icon: 'error',
                showCancelButton: true,
                confirmButtonText: 'نعم، احذف الكل',
                cancelButtonColor: '#d33'
            });

            if (secondWarning.isConfirmed) {
                proceedWithDelete = true;
                useForce = true;
            }
        }
    } 
    // السيناريو 2: الطالب خالص
    else {
        const confirm = await Swal.fire({
            title: 'تأكيد الحذف',
            text: 'سيتم حذف الطالب وسجله المالي بالكامل.',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، حذف',
            cancelButtonText: 'تراجع',
            confirmButtonColor: '#d33'
        });

        if (confirm.isConfirmed) {
            proceedWithDelete = true;
            useForce = true; // حذف قسري لتنظيف الفواتير المدفوعة
        }
    }

    // تنفيذ الحذف ثم الريلود
    if (proceedWithDelete) {
        try {
            const url = `${API_BASE_URL}/enrollments/${enrId}${useForce ? '?force=true' : ''}`;
            
            const response = await fetch(url, { method: 'DELETE' });

            if (response.ok) {
                // عرض رسالة النجاح
                await Swal.fire({
                    title: 'تم الحذف', 
                    text: 'تمت العملية بنجاح.', 
                    icon: 'success',
                    timer: 1500,
                    showConfirmButton: false
                }).then(() => {
                    // 🔥 هنا يحدث التحديث الكامل للصفحة
                    location.reload();
                });
            } else {
                const errorData = await response.json();
                Swal.fire('خطأ', errorData.message || 'حدث خطأ أثناء الحذف', 'error');
            }
        } catch (error) {
            console.error(error);
            Swal.fire('خطأ', 'مشكلة في الاتصال بالسيرفر', 'error');
        }
    }
}

async function viewOfferingDetails(ofrId) {
    const hiddenInput = document.getElementById('currentOfrIdForStudents');
    if(hiddenInput) hiddenInput.value = ofrId;
    
    const resultsDiv = document.getElementById('searchResults');
    resultsDiv.innerHTML = '<div class="p-3 text-center text-muted"><i class="fas fa-spinner fa-spin"></i> جاري جلب الطلاب...</div>';

    try {
        const response = await fetch(`${API_BASE_URL}/offerings/${ofrId}/suggested-students`);
        const suggestedStudents = await response.json();
        
        resultsDiv.innerHTML = ''; 
        if (!Array.isArray(suggestedStudents) || suggestedStudents.length === 0) {
            resultsDiv.innerHTML = '<div class="p-3 text-center text-danger small">لا يوجد طلاب مقترحون حالياً</div>';
        } else {
            // إضافة رأس القائمة مع زر "إضافة" وزر "اختيار الكل"
            let html = `
                <div class="p-2 bg-primary text-white d-flex justify-content-between align-items-center rounded-top shadow-sm">
                    <div class="form-check mb-0">
                        <input class="form-check-input" type="checkbox" id="selectAllStudents" onchange="toggleAllStudents(this)">
                        <label class="form-check-label small fw-bold" for="selectAllStudents">اختيار الكل</label>
                    </div>
                    <button id="mainEnrollBtn" class="btn btn-sm btn-light fw-bold shadow-sm" style="display:none;" onclick="handleEnrollmentLogic()">
                        إضافة المحددين (<span id="selectedCount">0</span>)
                    </button>
                </div>
                <div class="list-group list-group-flush border">`;

            suggestedStudents.forEach(s => {
                html += `
                    <div class="list-group-item d-flex align-items-center py-2">
                        <input class="form-check-input me-3 student-check" type="checkbox" 
                            onchange="updateEnrollmentButton()"
                            data-id="${s.std_id}" data-name="${s.full_name}" data-price="${s.default_price}">
                        <div class="flex-grow-1">
                            <span class="fw-bold d-block text-dark small">${s.full_name}</span>
                            <small class="text-muted">${s.std_code} | ${s.std_gender === 'M' ? 'ذكر' : 'أنثى'}</small>
                        </div>
                        <span class="badge bg-light text-success border">${s.default_price} ₪</span>
                    </div>`;
            });
            html += `</div>`;
            resultsDiv.innerHTML = html;

            // تفعيل مراقب الاختيارات
            setupCheckboxListeners();
        }
        
        loadCurrentStudents(ofrId);
        new bootstrap.Modal(document.getElementById('studentListModal')).show();
    } catch (e) { console.error("Details Error:", e); }
}

// 1. وظيفة "اختيار الكل"
function toggleAllStudents(source) {
    const checkboxes = document.querySelectorAll('.student-check');
    checkboxes.forEach(cb => {
        cb.checked = source.checked;
    });
    // تحديث الزر فوراً
    updateEnrollmentButton();
}

// 2. تحديث الزر (العدد والظهور)
function updateEnrollmentButton() {
    // 1. حساب العدد الفعلي حالياً
    const selectedCount = document.querySelectorAll('.student-check:checked').length;
    const btn = document.getElementById('mainEnrollBtn');
    
    // تأكد أن الزر موجود في الصفحة
    if (!btn) return;

    if (selectedCount > 0) {
        // 2. إظهار الزر
        btn.style.display = 'block';
        
        // 3. تحديث نص الزر بناءً على العدد (بدون استخدام innerText لعنصر خارجي)
        if (selectedCount === 1) {
            btn.innerHTML = `<i class="fas fa-user-plus me-1"></i> إضافة طالب (منفرد)`;
        } else {
            btn.innerHTML = `<i class="fas fa-users me-1"></i> إضافة (${selectedCount}) طلاب`;
        }
    } else {
        // 4. إخفاء الزر إذا كان العدد صفر
        btn.style.display = 'none';
        
        // إرجاع خانة "اختيار الكل" للحالة الفارغة
        const selectAllBox = document.getElementById('selectAllStudents');
        if (selectAllBox) selectAllBox.checked = false;
    }
}

// 3. تعديل دالة الإعداد للتأكد من ربط الأحداث
function setupCheckboxListeners() {
    const checks = document.querySelectorAll('.student-check');
    checks.forEach(check => {
        check.addEventListener('change', updateEnrollmentButton);
    });
}

function handleEnrollmentLogic() {
    const selectedStudents = document.querySelectorAll('.student-check:checked');
    
    if (selectedStudents.length === 1) {
        // حالة طالب واحد: نستخدم الـ SweetAlert القديم (الشغل القديم)
        const s = selectedStudents[0];
        confirmQuickAdd(
            s.getAttribute('data-id'), 
            s.getAttribute('data-name'), 
            s.getAttribute('data-price')
        );
    } else if (selectedStudents.length > 1) {
        // حالة أكثر من طالب: نستخدم المنطق الجماعي الجديد
        confirmBulkAdd(selectedStudents);
    }
}

async function confirmBulkAdd(selectedElements) {
    const ofrId = document.getElementById('currentOfrIdForStudents').value;
    const count = selectedElements.length;
    const studentIds = Array.from(selectedElements).map(el => el.getAttribute('data-id'));

    const confirm = await Swal.fire({
        title: `تسجيل جماعي لـ ${count} طلاب`,
        text: `هل أنت متأكد من تسجيل جميع الطلاب المحددين في هذه الشعبة؟ سيتم إنشاء مطالبات مالية للجميع.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'نعم، سجل الجميع',
        cancelButtonText: 'تراجع',
        confirmButtonColor: '#28c76f'
    });

    if (confirm.isConfirmed) {
        // تنفيذ الإرسال الجماعي
        executeBulkEnrollment(studentIds, ofrId);
    }
}

async function executeBulkEnrollment(studentIds, ofrId) {
    // جلب تاريخ البدء (ممكن تأخذه من حقل في الصفحة أو تاريخ اليوم)
    const startDate = new Date().toISOString().split('T')[0]; 
    
    // إظهار لودر (Loading) بسيط
    Swal.fire({
        title: 'جاري التسجيل...',
        allowOutsideClick: false,
        didOpen: () => { Swal.showLoading(); }
    });

    try {
        const response = await fetch(`${API_BASE_URL}/offerings/enroll-bulk`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                std_ids: studentIds,
                ofr_id: ofrId,
                start_date: startDate,
                price: document.querySelector('.student-check:checked').getAttribute('data-price') // بفرض السعر موحد أو يؤخذ من أول طالب
            })
        });

        const result = await response.json();

        if (response.ok) {
            Swal.fire('تم بنجاح', result.message, 'success');
            // تحديث قائمة الطلاب في الصفحة
            loadCurrentStudents(ofrId);
            // إغلاق المودال أو تحديث قائمة المقترحات
            viewOfferingDetails(ofrId); 
        } else {
            Swal.fire('خطأ', result.message || 'فشلت العملية', 'error');
        }
    } catch (e) {
        console.error("Bulk Error:", e);
        Swal.fire('خطأ', 'تعذر الاتصال بالسيرفر', 'error');
    }
}


async function fetchFinishedOfferings() {
    try {
        const response = await fetch(`${API_BASE_URL}/offerings/finished`);
        const data = await response.json();
        const tbody = document.getElementById('finishedOfferingsBody');
        if (!tbody) return;
        
        tbody.innerHTML = '';
        const finishedData = Array.isArray(data) ? data : [];
        
        if (finishedData.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">لا يوجد مساقات مؤرشفة</td></tr>';
            return;
        }

        finishedData.forEach((item) => {
            tbody.innerHTML += `
                <tr>
                    <td class="text-end">
                        <div class="fw-bold text-dark">${item.crs_title}</div>
                    </td>
                    <td>
                        <div class="d-flex align-items-center justify-content-center">
                            <i class="fas fa-user-tie text-muted me-2"></i>
                            <span>${item.teacher_name}</span>
                        </div>
                    </td>
                    <td>
                        <span class="fw-bold text-primary">${item.student_count} طلاب</span>
                    </td>
                    <td>
                        <span class="text-muted"><i class="fas fa-door-open me-1"></i> ${item.rom_name}</span>
                    </td>
                    <td>
                        <span class="badge bg-success-subtle text-success border border-success px-3 py-1">
                            <i class="fas fa-check-circle me-1"></i> مؤرشفة
                        </span>
                    </td>
                </tr>`;
        });
    } catch (error) { console.error("Error fetching finished offerings:", error); }
}

async function loadDropdowns() {
    try {
        const response = await fetch(`${API_BASE_URL}/dropdowns`);
        const data = await response.json();
        const tSel = document.getElementById('ofrTeacherSelect');
        const rSel = document.getElementById('ofrRoomSelect');
        if (tSel) {
            tSel.innerHTML = '<option selected disabled>اختر المدرس...</option>';
            data.teachers.forEach(t => tSel.innerHTML += `<option value="${t.tch_id}">${t.tch_first_name} ${t.tch_family_name}</option>`);
        }
        if (rSel) {
            rSel.innerHTML = '<option selected disabled>اختر القاعة...</option>';
            data.rooms.forEach(r => rSel.innerHTML += `<option value="${r.rom_id}">${r.rom_name}</option>`);
        }
    } catch (e) { console.error(e); }
}

async function openActivationModal(ofrId, title) {
    document.getElementById('currentOfrId').value = ofrId;
    document.getElementById('ofrCourseTitleDisplay').value = title;
    const teacherSelect = document.getElementById('ofrTeacherSelect');
    teacherSelect.innerHTML = '<option selected disabled>جاري جلب المدرسين المتخصصين...</option>';
    document.getElementById('scheduleContainer').innerHTML = '';
    document.getElementById('totalHoursDisplay').innerText = "0.0 ساعة / شهر";
    teacherScheduleData = null;

    try {
        const response = await fetch(`${API_BASE_URL}/offerings/${ofrId}/qualified-teachers`);
        const teachers = await response.json();
        teacherSelect.innerHTML = '<option selected disabled>اختر المدرس المتخصص...</option>';
        if (teachers.length === 0) {
            teacherSelect.innerHTML = '<option disabled>❌ لا يوجد مدرس متخصص</option>';
        } else {
            teachers.forEach(t => {
                teacherSelect.innerHTML += `<option value="${t.tch_id}">${t.tch_first_name} ${t.tch_family_name}</option>`;
            });
        }
    } catch (error) { console.error("Error:", error); }
    new bootstrap.Modal(document.getElementById('addOfferingModal')).show();
}

document.getElementById('ofrTeacherSelect').addEventListener('change', async function() {
    const tchId = this.value;
    document.getElementById('scheduleContainer').innerHTML = '';
    const success = await handleTeacherChange(tchId);
    if(success) updateSummary();
});

async function handleTeacherChange(tchId) {
    if (!tchId) return false;
    teacherScheduleData = null;
    teacherExistingWeeklyMinutes = 0;
    try {
        const [scheduleRes, hoursRes] = await Promise.all([
            fetch(`${API_BASE_URL}/teachers/${tchId}/full-schedule`),
            fetch(`${API_BASE_URL}/teachers/${tchId}/monthly-hours`)
        ]);
        teacherScheduleData = await scheduleRes.json();
        const hData = await hoursRes.json();
        teacherExistingWeeklyMinutes = (parseFloat(hData.monthlyHours) * 60) / 4;
        return true;
    } catch (error) {
        console.error("Error loading teacher:", error);
        return false;
    }
}

function getNextDate(dayName) {
    const days = { 'الأحد': 0, 'الإثنين': 1, 'الثلاثاء': 2, 'الأربعاء': 3, 'الخميس': 4, 'الجمعة': 5, 'السبت': 6 };
    const targetDay = days[dayName.trim()];
    const today = new Date();
    const res = new Date(today);
    let diff = (targetDay - today.getDay() + 7) % 7;
    if (diff === 0) diff = 7;
    res.setDate(today.getDate() + diff);
    return res;
}


function addNewScheduleRow(dayVal = null, durVal = "60", timeVal = null, isLoading = false) {
    // 1. التحقق من وجود بيانات المدرس
    if (!teacherScheduleData) {
        if (!isLoading) Swal.fire('تنبيه', 'اختر المدرس أولاً', 'info');
        return;
    }

    const container = document.getElementById('scheduleContainer');
    const rowId = Date.now() + Math.floor(Math.random() * 1000); 
    const workingDays = teacherScheduleData.working_hours.map(h => h.avl_day_of_week);

    // 2. بناء الـ HTML
    // ملاحظة: جعلنا الـ value في المدة أرقاماً صريحة لسهولة الحساب
    const rowHtml = `
        <div class="row g-2 mb-2 align-items-center border-bottom pb-2 schedule-row" id="row-${rowId}">
            <div class="col-md-3">
                <label class="form-label small d-md-none fw-bold">اليوم</label>
                <select class="form-select day-select" onchange="handleDayChange(this, '${rowId}')">
                    <option selected disabled>اليوم...</option>
                    ${workingDays.map(day => `
                        <option value="${day}" ${day === dayVal ? 'selected' : ''}>${day}</option>
                    `).join('')}
                </select>
            </div>
            <div class="col-md-3">
                <label class="form-label small d-md-none fw-bold">المدة</label>
                <select class="form-select row-duration" onchange="updateSummary()">
                    <option value="45" ${durVal == 45 ? 'selected' : ''}>45 دقيقة</option>
                    <option value="60" ${durVal == 60 ? 'selected' : ''}>ساعة واحدة</option>
                    <option value="90" ${durVal == 90 ? 'selected' : ''}>ساعة ونصف</option>
                    <option value="120" ${durVal == 120 ? 'selected' : ''}>ساعتين</option>
                    <option value="180" ${durVal == 180 ? 'selected' : ''}>3 ساعات</option>
                </select>
            </div>
            <div class="col-md-4">
                <label class="form-label small d-md-none fw-bold">وقت البدء</label>
                <select class="form-select time-select" id="time-${rowId}" onchange="updateSummary()">
                    <option selected disabled>الوقت...</option>
                    ${timeVal ? `<option value="${timeVal}" selected>${timeVal}</option>` : ''}
                </select>
            </div>
            <div class="col-md-2 text-center mt-2 mt-md-0">
                <button type="button" class="btn btn-outline-danger w-100" onclick="removeRow('${rowId}')">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>`;

    container.insertAdjacentHTML('beforeend', rowHtml);

    // 3. منطق التعبئة التلقائية
    if (dayVal) {
        setTimeout(() => {
            const selectElem = document.querySelector(`#row-${rowId} .day-select`);
            if (selectElem) {
                handleDayChange(selectElem, rowId, timeVal);
            }
        }, 50);
    }
    
    // تحديث الملخص بعد الإضافة
    updateSummary();
}

function removeRow(rowId) {
    const row = document.getElementById(`row-${rowId}`);
    if (row) {
        row.remove();
        updateSummary();
    }
}


function refreshAllTimes() {
    const rows = document.querySelectorAll('.schedule-row');
    const modalBusy = [];
    rows.forEach(r => {
        const d = r.querySelector('.day-select').value;
        const t = r.querySelector('.time-select').value;
        const dur = parseInt(r.querySelector('.row-duration').value);
        if (d && t.includes(':')) {
            const start = timeToMin(t);
            modalBusy.push({ day: d, start: start, end: start + dur });
        }
    });

    rows.forEach(row => {
        const dSel = row.querySelector('.day-select');
        const tSel = row.querySelector('.time-select');
        const rowDur = parseInt(row.querySelector('.row-duration').value);
        const currentVal = tSel.value;

        if (dSel.value && dSel.value !== "اليوم...") {
            const dayWork = teacherScheduleData.working_hours.find(h => h.avl_day_of_week === dSel.value);
            const dbBusy = teacherScheduleData.busy_slots.filter(s => s.sch_day_of_week === dSel.value);
            const startMin = timeToMin(dayWork.avl_start_time);
            const endMin = timeToMin(dayWork.avl_end_time);

            let options = `<option selected disabled>${currentVal.includes(':') ? currentVal : 'الوقت...'}</option>`;
            
            for (let curr = startMin; curr + rowDur <= endMin; curr += 15) {
                const currEnd = curr + rowDur;
                const conflictDb = dbBusy.some(s => curr < timeToMin(s.sch_end_time) && currEnd > timeToMin(s.sch_start_time));
                const conflictModal = modalBusy.some(s => s.day === dSel.value && curr < s.end && currEnd > s.start && s.start !== timeToMin(currentVal));
                
                if (!conflictDb && !conflictModal) {
                    options += `<option value="${minToTime(curr)}">${minToTime(curr)} (${minToTime(currEnd)})</option>`;
                }
            }
            tSel.innerHTML = options;
        }
    });
}

function timeToMin(t) {
    if (!t || !t.includes(':')) return 0;
    const [h, m] = t.split(':');
    return parseInt(h) * 60 + parseInt(m);
}

function minToTime(m) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    return `${h.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;
}

function updateSummary() {
    const dateInput = document.getElementById('ofrStartDate');
    const rows = document.querySelectorAll('.schedule-row');
    let nextDates = [];
    let newCourseWeeklyMin = 0;

    rows.forEach(row => {
        const day = row.querySelector('.day-select').value;
        const time = row.querySelector('.time-select').value;
        const dur = parseInt(row.querySelector('.row-duration').value);
        if (day && day !== "اليوم...") {
            nextDates.push(getNextDate(day).getTime());
            if (time && time.includes(':')) newCourseWeeklyMin += dur;
        }
    });

    if (nextDates.length > 0) dateInput.value = new Date(Math.min(...nextDates)).toISOString().split('T')[0];
    else dateInput.value = "";

    const courseMonthlyHours = (newCourseWeeklyMin * 4) / 60;
    const display = document.getElementById('totalHoursDisplay');
    
    if (display) {
        display.innerText = courseMonthlyHours.toFixed(1) + " ساعة / شهر";
        
        if (courseMonthlyHours > 14) {
            display.className = "fw-bold fs-5 text-danger";
        } else {
            display.className = "fw-bold fs-5 text-success";
        }
    }

    refreshAllTimes();
    
    return { courseHours: courseMonthlyHours };
}

async function saveOffering() {
    // جلب إجمالي الساعات من دالة التحديث (تأكد أن الدالة ترجع كائن فيه courseHours)
    const summary = updateSummary(); 
    const courseHours = summary ? summary.courseHours : 0;
    
    // 1. التحقق من ساعات المساق
    if (courseHours > 14) {
        const res = await Swal.fire({
            title: 'تجاوز ساعات المساق!',
            html: `ساعات هذا المساق الشهرية <b>(${courseHours})</b> تتجاوز الحد المسموح (14).<br>هل تريد المتابعة؟`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'نعم، اعتمد',
            cancelButtonText: 'إلغاء',
            confirmButtonColor: '#d33'
        });
        if (!res.isConfirmed) return;
    }

    const modalTitle = document.querySelector('#addOfferingModal .modal-title').innerText;
    const isEditMode = modalTitle.includes('تعديل'); 
    const currentId = document.getElementById('currentOfrId').value;
    
    const payload = {
        offeringId: currentId && currentId.trim() !== "" ? currentId : null, 
        teacherId: document.getElementById('ofrTeacherSelect').value,
        roomId: document.getElementById('ofrRoomSelect').value,
        startDate: document.getElementById('ofrStartDate').value,
        schedules: []
    };

    // 2. تجميع المواعيد وتنظيف البيانات
    let hasDurationError = false;
// داخل دالة saveOffering
document.querySelectorAll('.schedule-row').forEach(row => {
    const day = row.querySelector('.day-select').value;
    const start = row.querySelector('.time-select').value;
    const durationMinutes = row.querySelector('.row-duration').value;

    if (day && day !== 'اليوم...' && start && start !== 'الوقت...') {
        // تحويل الدقائق إلى ساعات (مثلاً 90 دقيقة تصبح 1.5 ساعة)
        const durationInHours = parseFloat(durationMinutes) / 60;
        
        const cleanStart = start.split(':').slice(0, 2).join(':'); 
        
        payload.schedules.push({ 
            day: day, 
            startTime: cleanStart, 
            duration: durationInHours // نرسلها كـ 1 أو 1.5 أو 2
        });
    }
});

    if (hasDurationError) {
        Swal.fire('خطأ في البيانات', 'يرجى تحديد مدة زمنية صالحة (ساعات) لكل موعد', 'error');
        return;
    }

    // 3. التحقق من اكتمال البيانات الأساسية
    if (!payload.teacherId || !payload.roomId || !payload.startDate || payload.schedules.length === 0) {
        Swal.fire('بيانات ناقصة', 'تأكد من اختيار المدرس، القاعة، والمواعيد', 'warning');
        return;
    }

    try {
        Swal.fire({ title: 'جاري الحفظ...', didOpen: () => Swal.showLoading(), allowOutsideClick: false });

        const url = `/api/offerings/activate`; // يفضل توحيد المسار واستخدام ID للتمييز
        const method = 'POST'; 

        const res = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const resData = await res.json();

        if (res.ok) {
            Swal.fire('تم بنجاح', 'تمت العملية بنجاح', 'success').then(() => location.reload());
        } else {
            Swal.fire('خطأ في الحفظ', resData.error || 'حدث خطأ غير متوقع', 'error');
        }
    } catch (e) { 
        console.error(e);
        Swal.fire('خطأ اتصال', 'تعذر الاتصال بالسيرفر', 'error');
    }
}

function handleDayChange(selectElement, rowId, selectedTime = null) {
    const selectedDay = selectElement.value;
    const timeSelect = document.getElementById(`time-${rowId}`);
    
    if (!timeSelect) return;

    // 1. تنظيف قائمة الوقت الحالية
    timeSelect.innerHTML = '<option selected disabled>جاري حساب الأوقات...</option>';

    if (!teacherScheduleData || !teacherScheduleData.working_hours) {
        timeSelect.innerHTML = '<option disabled>❌ لا توجد بيانات للمدرس</option>';
        return;
    }

    // 2. فلترة ساعات العمل بناءً على اليوم المختار
    const dayHours = teacherScheduleData.working_hours.filter(h => h.avl_day_of_week === selectedDay);

    if (dayHours.length === 0) {
        timeSelect.innerHTML = '<option disabled>❌ المدرس لا يعمل في هذا اليوم</option>';
    } else {
        // 3. بناء خيارات الوقت (مثلاً: من 08:00 إلى 14:00)
        let optionsHtml = '<option selected disabled>اختر الوقت...</option>';
        
        dayHours.forEach(slot => {
            // هنا نقوم بإنشاء خيارات الوقت (بناءً على نظامك، هل هي فترات أم وقت بدء؟)
            // سنفترض أننا نضع وقت البدء المتاح
            const timeValue = slot.avl_start_time.substring(0, 5); // نأخذ HH:MM
            const isSelected = (selectedTime && selectedTime.substring(0, 5) === timeValue) ? 'selected' : '';
            
            optionsHtml += `<option value="${timeValue}" ${isSelected}>${timeValue}</option>`;
        });

        timeSelect.innerHTML = optionsHtml;
    }

    // 4. تحديث الإجمالي
    updateSummary();
}

function setupSearch() {
    const input = document.getElementById('mainSearchInput');
    if (input) {
        input.addEventListener('keyup', function() {
            let val = this.value.toLowerCase();
            document.querySelectorAll("#offeringsTableBody tr, #pendingSubjectsBody tr").forEach(row => {
                row.style.display = (row.innerText.toLowerCase().indexOf(val) > -1) ? "" : "none";
            });
        });
    }
}

function setupRoomAlert() {
    const sel = document.getElementById('ofrRoomSelect');
    if (sel) {
        sel.addEventListener('change', function() {
            const name = this.options[this.selectedIndex].text;
            if (name.toUpperCase().includes('C') || name.includes('ج')) {
                Swal.fire({
                    title: 'تنبيه: قاعة الإدارة (C)',
                    text: 'هذه القاعة مخصصة للإدارة، هل أنت متأكد؟',
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonText: 'نعم، استخدمها',
                    cancelButtonText: 'تراجع'
                }).then((r) => { if (!r.isConfirmed) this.selectedIndex = 0; });
            }
        });
    }
}

async function searchStudent() {
    const q = document.getElementById('searchExistingStudentInput').value;
    if (q.length < 2) return;
    const res = await fetch(`${API_BASE_URL}/students/search?q=${q}`);
    const students = await res.json();
    const resultDiv = document.getElementById('searchResults');
    resultDiv.innerHTML = '';
    resultDiv.style.display = 'block';
    students.forEach(s => {
        resultDiv.innerHTML += `
            <button type="button" class="list-group-item list-group-item-action" onclick="confirmAddStudent('${s.std_id}', '${s.full_name}')">
                ${s.full_name} <small class="text-muted">(${s.std_code})</small>
            </button>`;
    });
}

async function confirmAddStudent(stdId, stdName, defaultPrice) {
    const ofrId = document.getElementById('currentOfrIdForStudents').value;
    const finalPrice = parseFloat(defaultPrice) || 0;

    const confirm = await Swal.fire({
        title: `تسجيل ${stdName}`,
        html: `سيتم تسجيل الطالب وإنشاء مطالبة مالية بقيمة <b>${finalPrice} ₪</b>.<br>هل أنت متأكد؟`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'تأكيد التسجيل',
        cancelButtonText: 'تراجع',
        confirmButtonColor: '#28c76f'
    });

    if (confirm.isConfirmed) {
        executeEnrollment(stdId, ofrId, finalPrice);
    }
}

async function executeEnrollment(stdId, ofrId, price) {
    try {
        const res = await fetch(`${API_BASE_URL}/offerings/enroll-existing`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ 
                std_id: stdId, 
                ofr_id: ofrId, 
                price: price,
                start_date: new Date().toISOString().split('T')[0]
            })
        });

        if (res.ok) {
            // عرض رسالة النجاح ثم عمل ريلود
            await Swal.fire({
                title: 'تم التسجيل بنجاح',
                text: `تمت إضافة الطالب بقيمة ${price} ₪`,
                icon: 'success',
                timer: 1500, // ينتظر 1.5 ثانية
                showConfirmButton: false
            }).then(() => {
                // 🔥 هنا يحدث التحديث الكامل للصفحة
                location.reload();
            });

        } else {
            const data = await res.json();
            Swal.fire('خطأ', data.message || 'تعذر تسجيل الطالب', 'error');
        }
    } catch (e) {
        console.error(e);
        Swal.fire('خطأ', 'حدث خطأ في الاتصال بالسيرفر', 'error');
    }
}

function openExternalCourseModal() {
    Swal.fire({
        title: 'قيد الإنشاء',
        text: 'هذه الميزة لسا مش جاهزة، جاري العمل عليها حالياً 👷‍♂️',
        icon: 'info',
        confirmButtonText: 'تمام'
    });
}

async function saveExternalCourse() {
    // 1. تجميع البيانات
    const courseData = {
        is_external: true, // علامة مميزة للسيرفر أن هذه دورة خارجية
        
        // بيانات الدورة
        title: document.getElementById('extCourseTitle').value,
        price: document.getElementById('extPrice').value,
        max_capacity: document.getElementById('extMaxCapacity').value,
        
        // بيانات المدرس الخارجي
        teacher_name: document.getElementById('extTeacherName').value,
        teacher_phone: document.getElementById('extTeacherPhone').value,
        teacher_percentage: document.getElementById('extTeacherPercent').value, // النسبة
        agreement_note: document.getElementById('extAgreementNote').value,
        
        // المواعيد
        start_date: document.getElementById('extStartDate').value,
        end_date: document.getElementById('extEndDate').value,
        schedule_text: document.getElementById('extSchedule').value
    };

    // 2. التحقق من الحقول الإجبارية
    if (!courseData.title || !courseData.teacher_name || !courseData.price || !courseData.teacher_percentage) {
        Swal.fire('بيانات ناقصة', 'يرجى تعبئة اسم الدورة، اسم المدرس، السعر، والنسبة المتفق عليها.', 'warning');
        return;
    }

    // 3. الإرسال للسيرفر
    try {
        const response = await fetch(`${API_BASE_URL}/offerings/external`, { // يفضل عمل راوت خاص
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(courseData)
        });

        if (response.ok) {
            Swal.fire('تم بنجاح', 'تم طرح الدورة الخارجية وحفظ بيانات التعاقد', 'success')
            .then(() => location.reload());
        } else {
            const err = await response.json();
            Swal.fire('خطأ', err.message || 'حدث خطأ أثناء الحفظ', 'error');
        }
    } catch (e) {
        console.error(e);
        Swal.fire('خطأ', 'مشكلة في الاتصال', 'error');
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

