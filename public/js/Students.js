/**
 * Students.js - النسخة الذكية (Create on Demand)
 */

// 1. القوائم الثابتة (المرجع الأساسي للأسماء)
const CURRICULUM_RULES = {
"basic": ["علوم", "لغة عربية", "رياضيات", "لغة إنجليزية", 
    "لغة إنجليزية (تأسيس إبتدائي مبتدئ)", 
    "لغة إنجليزية (تأسيس إبتدائي متوسط)", 
    "لغة إنجليزية (تأسيس إعدادي)"
],    "10": ["فيزياء", "كيمياء", "أحياء", "لغة إنجليزية", "لغة عربية", "رياضيات"],
    "sci": ["رياضيات", "عربي 1", "لغة إنجليزية", "فيزياء", "كيمياء", "أحياء", "دين", "تكنولوجيا"],
    "lit": ["رياضيات", "عربي 1", "لغة إنجليزية", "عربي 2", "ثقافة علمية", "تاريخ", "جغرافيا", "دين", "تكنولوجيا"]
};

// 2. دالة تحديد المواد
function getRequiredSubjects(grade, branch) {
    if (grade === 'external') return [];
    const g = parseInt(grade);
    if (g >= 1 && g <= 9) return CURRICULUM_RULES["basic"];
    if (g === 10) return CURRICULUM_RULES["10"];
    if (g === 11 || g === 12) {
        if (branch === 'علمي' || branch === 'صناعي') return CURRICULUM_RULES["sci"];
        if (branch === 'أدبي' || branch === 'شرعي') return CURRICULUM_RULES["lit"];
    }
    return [];
}


// 3. دالة تقدير السعر (في حال المادة مش موجودة بالداتا بيز)
function getEstimatedPrice(grade, subjectName) {
    if (subjectName.includes('عربي 2')) return 30; // حالة خاصة
    const g = parseInt(grade);
    if (g >= 1 && g <= 6) return 30;
    if (g >= 7 && g <= 9) return 40;
    if (g >= 10 && g <= 12) return 50;
    return 50; // افتراضي
}

// 4. تحديث واجهة المواد
// ==========================================
// تحديث واجهة المواد (مع دعم الجنس والفصل)
// ==========================================
async function updateCoursesUI(forceGrade = null) {
    let grade = forceGrade || document.getElementById('stdGrade').value;
    let branch = document.getElementById('stdBranchTrack').value;
    let gender = document.getElementById('stdGender').value;
    const listContainer = document.getElementById('coursesCheckboxList');

    if (!grade || !gender) return;
    listContainer.innerHTML = '<div class="text-center py-2"><i class="fas fa-spinner fa-spin"></i></div>';

    try {
        const response = await fetch(`/api/offerings/active?grade=${grade}&branch=${encodeURIComponent(branch || '')}&gender=${gender}`);
        const allOfferings = await response.json(); 
        
        listContainer.innerHTML = ''; 
        const targetSubjects = getRequiredSubjects(grade, branch);
        const displayedOfferingIds = new Set();

        targetSubjects.forEach(subjectName => {
            // توحيد الحروف للمقارنة (ي -> ى) لضمان المطابقة
            const normalize = (str) => str.replace(/ي/g, 'ى').trim().replace(/\s+/g, ' ');
            const cleanSubject = normalize(subjectName);

            const matchingOfferings = allOfferings.filter(ofr => {
                const cleanOfrTitle = normalize(ofr.title);
                
                if (cleanSubject === normalize("لغة إنجليزية")) {
                    return cleanOfrTitle.includes(normalize("لغة إنجليزية")) && 
                           !cleanOfrTitle.includes(normalize("تأسيس")) && 
                           !displayedOfferingIds.has(ofr.id);
                } 
                
                // مطابقة التأسيس: هل "تأسيس متوسط" جزء من "تأسيس متوسط - صف 2"؟
                return cleanOfrTitle.includes(cleanSubject) && !displayedOfferingIds.has(ofr.id);
            });

            const subjectBox = document.createElement('div');
            subjectBox.className = 'mb-3 p-2 border rounded bg-light-faded';
            subjectBox.innerHTML = `<div class="fw-bold border-bottom mb-2 pb-1 text-dark">${subjectName}</div>`;

            if (matchingOfferings.length > 0) {
                matchingOfferings.forEach(course => {
                    renderCheckbox(subjectBox, course);
                    displayedOfferingIds.add(course.id);
                });
            } else {
                // إذا لم يجد السيرفر المساق (بسبب الـ SQL) سيظهر هنا "تسجيل مبدئي"
                const estimatedPrice = getEstimatedPrice(grade, subjectName);
                renderCheckbox(subjectBox, {
                    id: `NEW|${subjectName}|${estimatedPrice}`, 
                    title: `${subjectName} (تسجيل مبدئي)`,
                    teacher: 'تلقائي', price: estimatedPrice, isPending: true
                });
            }
            listContainer.appendChild(subjectBox);
        });
    } catch (err) {
        listContainer.innerHTML = `<p class="text-danger small">خطأ في التحميل</p>`;
    }
}

// دوال مساعدة للرسم
function createHeader(text, color) {
    const h6 = document.createElement('h6');
    h6.className = `fw-bold text-${color} small mt-2 mb-1 border-bottom pb-1`;
    h6.innerText = text;
    return h6;
}

function renderCheckbox(container, course) {
    const isPending = course.isPending;
    const badgeColor = isPending ? 'bg-warning text-dark' : 'bg-success-subtle text-success';
    const borderClass = isPending ? 'border-warning' : 'border-success-subtle';
    
    const div = document.createElement('div');
    div.className = 'form-check mb-1 ms-2';
    div.innerHTML = `
        <input class="form-check-input course-checkbox" type="checkbox" value="${course.id}" id="chk_${course.id}">
        <label class="form-check-label small w-100 cursor-pointer" for="chk_${course.id}">
            <div class="d-flex justify-content-between align-items-center">
                <span>${course.title} <span class="text-muted small">(${course.teacher})</span></span>
                <span class="badge ${badgeColor} border ${borderClass} ms-1">${course.price}₪</span>
            </div>
        </label>
    `;
    container.appendChild(div);
}

// ... (باقي كود Students.js: التهيئة، الحفظ، التعديل كما هو سابقاً) ...
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    fetchStudents(); // جلب الجدول
    document.getElementById('stdGender').addEventListener('change', updateCoursesUI);
    // أزرار الحفظ والإغلاق
    const saveBtn = document.getElementById('saveStudentBtn');
    if(saveBtn) saveBtn.addEventListener('click', saveStudent);

    // القوائم المنسدلة في المودال
    const stdStage = document.getElementById('stdStage');
    const stdGrade = document.getElementById('stdGrade');
    const stdBranch = document.getElementById('stdBranchTrack');

    if(stdStage) stdStage.addEventListener('change', updateGradesList);
    
    if(stdGrade) {
        stdGrade.addEventListener('change', () => {
            handleGradeChange(); 
            updateCoursesUI();   
        });
    }
    
    if(stdBranch) {
        stdBranch.addEventListener('change', updateCoursesUI);
    }

    // البحث والفلترة
    const searchType = document.getElementById('searchType');
    if(searchType) searchType.addEventListener('change', renderSearchInput);
    
    const filterInput = document.getElementById('filterValue');
    if(filterInput) filterInput.addEventListener('input', debounce(fetchStudents, 500));

    // فتح المودال (إضافة جديد)
    const addBtn = document.querySelector('[data-bs-target="#addStudentModal"]');
    if(addBtn) {
        addBtn.addEventListener('click', () => {
            resetModal();
            document.getElementById('studentModalTitle').textContent = 'إضافة طالب جديد';
        });
    }

    // Sidebar Toggle
    const sidebarToggle = document.getElementById('sidebarToggle');
    if(sidebarToggle) {
        sidebarToggle.addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('active');
        });
    }
    const brandLogo = document.getElementById('brandLogo');
    if(brandLogo) {
        brandLogo.addEventListener('click', () => {
            document.getElementById('sidebar').classList.toggle('collapsed');
            document.querySelector('.main-content').classList.toggle('expanded');
        });
    }
});



// ==========================================
// 5. دوال مساندة للمودال
// ==========================================
function updateGradesList() {
    const stage = document.getElementById('stdStage').value;
    const gradeSelect = document.getElementById('stdGrade');
    const divBranch = document.getElementById('divBranch');
    const divAge = document.getElementById('divAge');
    const divGrade = document.getElementById('divGrade');

    gradeSelect.innerHTML = '<option value="" selected disabled>اختر الصف...</option>';
    gradeSelect.disabled = false;
    divBranch.classList.add('d-none');
    
    if (stage === 'خارجي') {
        divGrade.classList.add('d-none');
        divAge.classList.remove('d-none');
        updateCoursesUI('external'); 
    } else {
        divGrade.classList.remove('d-none');
        divAge.classList.add('d-none');
        document.getElementById('coursesCheckboxList').innerHTML = '<p class="text-muted small">اختر الصف لعرض المواد...</p>';

        let min=1, max=12;
        if (stage === 'ابتدائي') { min=1; max=6; }
        else if (stage === 'إعدادي') { min=7; max=9; }
        else if (stage === 'ثانوي') { min=10; max=12; }

        for (let i = min; i <= max; i++) {
            gradeSelect.innerHTML += `<option value="${i}">الصف ${i}</option>`;
        }
    }
}

function handleGradeChange() {
    const grade = document.getElementById('stdGrade').value;
    const divBranch = document.getElementById('divBranch');
    
    if (grade === '11' || grade === '12') {
        divBranch.classList.remove('d-none');
    } else {
        divBranch.classList.add('d-none');
        document.getElementById('stdBranchTrack').value = ''; 
    }
}

function resetModal() {
    document.getElementById('studentForm').reset();
    document.getElementById('stdIdHidden').value = ''; 
    document.getElementById('coursesCheckboxList').innerHTML = '<p class="text-muted small">اختر الصف لعرض المواد...</p>';
    document.getElementById('divBranch').classList.add('d-none');
    document.getElementById('divAge').classList.add('d-none');
    document.getElementById('divGrade').classList.remove('d-none');
    document.getElementById('stdGrade').innerHTML = '<option>اختر المرحلة أولاً</option>';
    document.getElementById('stdGrade').disabled = true;
}

// ==========================================
// 6. العمليات (CRUD)
// ==========================================
async function saveStudent() {
    const firstName = document.getElementById('stdFirstName').value.trim();
    const middleName = document.getElementById('stdMiddleName').value.trim();
    const lastName = document.getElementById('stdLastName').value.trim();
    const familyName = document.getElementById('stdFamilyName').value.trim();
    const gender = document.getElementById('stdGender').value;
    const stage = document.getElementById('stdStage').value;
    const grade = document.getElementById('stdGrade').value;
    const branch = document.getElementById('stdBranchTrack').value;
    const age = document.getElementById('stdAge').value;
    const phonePrimary = document.getElementById('stdPhonePrimary').value.trim();
    const phoneParent = document.getElementById('stdParentPhone').value.trim();
    const whatsPrefix = document.getElementById('whatsappPrefix').value;
    const whatsNum = document.getElementById('whatsappNumber').value.trim();

    if (!firstName || !middleName || !lastName || !familyName || !gender || !stage || !phonePrimary || !phoneParent || !whatsNum) {
        Swal.fire('تنبيه', 'الرجاء تعبئة كافة الحقول المطلوبة.', 'warning'); return;
    }
    if (stage === 'خارجي' && !age) { Swal.fire('تنبيه', 'الرجاء إدخال العمر.', 'warning'); return; }
    if (stage !== 'خارجي' && !grade) { Swal.fire('تنبيه', 'الرجاء اختيار الصف.', 'warning'); return; }

    const fullWhatsapp = `${whatsPrefix}${whatsNum}`;
    const selectedOfferings = [];
    document.querySelectorAll('.course-checkbox:checked').forEach(cb => selectedOfferings.push(cb.value));

    const stdId = document.getElementById('stdIdHidden').value;
    
    const studentData = {
        std_first_name: firstName, std_middle_name: middleName, std_last_name: lastName, std_family_name: familyName,
        std_gender: gender, std_stage: stage,
        std_grade: (stage === 'خارجي') ? null : grade,
        std_branch_track: (stage === 'خارجي' || grade < 11) ? null : branch,
        std_age: (stage === 'خارجي') ? age : null,
        std_phone_primary: phonePrimary, std_parent_phone: phoneParent, std_whatsapp_with_prefix: fullWhatsapp, 
        std_address: document.getElementById('stdAddress').value || null,
        std_notes: document.getElementById('stdNotes').value || null,
        selected_offerings: stdId ? [] : selectedOfferings 
    };

    const url = stdId ? `/api/students/update/${stdId}` : '/api/students/add';
    const method = stdId ? 'PUT' : 'POST';

    Swal.fire({ title: 'جاري الحفظ...', didOpen: () => Swal.showLoading() });

    try {
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(studentData)
        });
        const result = await response.json();

        if (response.ok) {
            Swal.fire({ icon: 'success', title: 'تمت العملية', text: result.message, timer: 1500 });
            bootstrap.Modal.getInstance(document.getElementById('addStudentModal')).hide();
            fetchStudents();
            resetModal();
        } else {
            throw new Error(result.message);
        }
    } catch (err) { Swal.fire('خطأ', err.message, 'error'); }
}

async function editStudent(id) {
    try {
        const response = await fetch(`/api/students/${id}`);
        if (!response.ok) throw new Error('فشل جلب البيانات');
        const student = await response.json();

        document.getElementById('stdIdHidden').value = student.std_id;
        document.getElementById('stdFirstName').value = student.std_first_name;
        document.getElementById('stdMiddleName').value = student.std_middle_name || '';
        document.getElementById('stdLastName').value = student.std_last_name || '';
        document.getElementById('stdFamilyName').value = student.std_family_name || '';
        document.getElementById('stdGender').value = student.std_gender;
        document.getElementById('stdPhonePrimary').value = student.std_phone_primary;
        document.getElementById('stdParentPhone').value = student.std_parent_phone;
        document.getElementById('stdAddress').value = student.std_address || '';
        document.getElementById('stdNotes').value = student.std_notes || '';

        if (student.std_whatsapp_with_prefix) {
            const fullWhats = student.std_whatsapp_with_prefix;
            const prefix = fullWhats.startsWith('+') ? fullWhats.substring(0, 4) : '+970'; 
            const num = fullWhats.startsWith('+') ? fullWhats.substring(4) : fullWhats;
            document.getElementById('whatsappPrefix').value = prefix;
            document.getElementById('whatsappNumber').value = num;
        }

        document.getElementById('stdStage').value = student.std_stage;
        updateGradesList();

        if (student.std_stage === 'خارجي') {
            document.getElementById('stdAge').value = student.std_age;
        } else {
            document.getElementById('stdGrade').value = student.std_grade;
            handleGradeChange();
            if (student.std_branch_track) document.getElementById('stdBranchTrack').value = student.std_branch_track;
        }

        document.getElementById('studentModalTitle').textContent = `تعديل: ${student.std_first_name} ${student.std_family_name}`;
        document.getElementById('coursesCheckboxList').innerHTML = '<div class="alert alert-warning small">تعديل المواد يتم من صفحة "المالية" أو "التسجيل".</div>';
        
        new bootstrap.Modal(document.getElementById('addStudentModal')).show();
    } catch (err) { console.error(err); }
}

function confirmDeleteStudent(id) {
    Swal.fire({
        title: 'هل أنت متأكد؟', text: "سيتم حذف الطالب وكافة سجلاته!", icon: 'warning',
        showCancelButton: true, confirmButtonColor: '#d33', confirmButtonText: 'نعم، حذف'
    }).then(async (result) => {
        if (result.isConfirmed) {
            try {
                const response = await fetch(`/api/students/delete/${id}`, { method: 'DELETE' });
                const res = await response.json();
                if (response.ok) {
                    Swal.fire('تم الحذف', res.message, 'success');
                    fetchStudents();
                } else throw new Error(res.message);
            } catch (err) { Swal.fire('خطأ', err.message, 'error'); }
        }
    });
}

// ================== 7. البحث والجدول ==================
async function fetchStudents() {
    const studentsTableBody = document.getElementById('studentsTableBody');
    studentsTableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4"><i class="fas fa-spinner fa-spin"></i> جاري البحث...</td></tr>';
    
    const searchType = document.getElementById('searchType').value;
    const filterValue = document.getElementById('filterValue') ? document.getElementById('filterValue').value : '';

    let url = '/api/students';
    const params = new URLSearchParams();
    if (filterValue) {
        if (searchType === 'search') params.append('search', filterValue);
        else if (searchType === 'gender') params.append('gender', filterValue);
        else if (searchType === 'stage') params.append('stage', filterValue);
        else if (searchType === 'grade') params.append('grade', filterValue);
        else if (searchType === 'branch') params.append('track', filterValue);
    }
    if (params.toString()) url += '?' + params.toString();

    try {
        const response = await fetch(url);
        const students = await response.json();
        studentsTableBody.innerHTML = '';
        if (students.length === 0) {
            studentsTableBody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">لا يوجد نتائج.</td></tr>';
            return;
        }

        students.forEach(student => {
            let details = '';
            if (student.std_stage === 'خارجي') details = `<span class="badge bg-secondary">خارجي</span> <small>(${student.std_age} سنة)</small>`;
            else details = `${student.std_grade ? 'صف ' + student.std_grade : ''} ${student.std_branch_track ? '(' + student.std_branch_track + ')' : ''} <span class="badge bg-light text-dark border">${student.std_stage}</span>`;

            const genderIcon = student.std_gender === 'M' ? '<i class="fas fa-male text-primary"></i>' : '<i class="fas fa-female text-danger"></i>';
            const fullName = `${student.std_first_name} ${student.std_middle_name || ''} ${student.std_last_name || ''} ${student.std_family_name}`;

            const row = document.createElement('tr');
            row.innerHTML = `
                <td class="fw-bold text-muted small">${student.std_code}</td>
                <td class="fw-bold text-dark text-nowrap">${genderIcon} &nbsp; ${fullName}</td>
                <td>${details}</td>
                <td dir="ltr" class="text-end small">${student.std_phone_primary || '-'}</td>
                <td dir="ltr" class="text-end small">${student.std_parent_phone || '-'}</td>
                <td class="small">${new Date(student.std_created_at).toLocaleDateString('ar-EG')}</td>
                <td>
                    <button class="btn btn-sm btn-outline-info" onclick="editStudent('${student.std_id}')" title="تعديل"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-outline-danger" onclick="confirmDeleteStudent('${student.std_id}')" title="حذف"><i class="fas fa-trash"></i></button>
                </td>
            `;
            studentsTableBody.appendChild(row);
        });
    } catch (err) { console.error(err); }
}

function renderSearchInput() {
    const type = document.getElementById('searchType').value;
    const container = document.getElementById('dynamicInputContainer');
    let html = '';

    if (type === 'search') {
        html = `<input type="text" class="form-control form-control-sm" id="filterValue" placeholder="اسم، كود، هاتف...">`;
    } else if (type === 'gender') {
        html = `<select class="form-select form-select-sm" id="filterValue"><option value="">الكل</option><option value="M">ذكر</option><option value="F">أنثى</option></select>`;
    } else if (type === 'stage') {
        html = `<select class="form-select form-select-sm" id="filterValue"><option value="">الكل</option><option value="ابتدائي">ابتدائي</option><option value="إعدادي">إعدادي</option><option value="ثانوي">ثانوي</option><option value="خارجي">خارجي</option></select>`;
    } else if (type === 'grade') {
        html = `<select class="form-select form-select-sm" id="filterValue"><option value="">الكل</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option><option value="7">7</option><option value="8">8</option><option value="9">9</option><option value="10">10</option><option value="11">11</option><option value="12">12</option></select>`;
    } else if (type === 'branch') {
        html = `<select class="form-select form-select-sm" id="filterValue"><option value="">الكل</option><option value="علمي">علمي</option><option value="أدبي">أدبي</option><option value="صناعي">صناعي</option><option value="شرعي">شرعي</option></select>`;
    }

    container.innerHTML = html;
    const newInput = document.getElementById('filterValue');
    if (type === 'search') newInput.addEventListener('input', debounce(fetchStudents, 500));
    else newInput.addEventListener('change', fetchStudents);
}

function debounce(func, timeout = 300) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => { func.apply(this, args); }, timeout); };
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