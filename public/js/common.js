// common.js - العقل المدبر لمركز ملهم التعليمي

document.addEventListener('DOMContentLoaded', () => {
    // 1. استخراج البيانات من الـ LocalStorage
    const userRole = localStorage.getItem('usr_role');
    const userId = localStorage.getItem('userId');
    const currentPath = window.location.pathname.toLowerCase();

    // 2. حماية الدخول: إذا لم يجد ID وهو ليس في صفحة اللوجين.. اطرده
    if (!userId && !currentPath.includes('login')) {
        window.location.href = '/Mulhem_Education_Center/login';
        return;
    }

    // 3. تطبيق الصلاحيات (إخفاء العناصر الممنوعة)
    applyRolePermissions(userRole);

    // 4. تشغيل ميزة الرابط النشط (Active Link) في السايد بار
    highlightActiveMenu();

    // 5. تفعيل زر الخروج مع التنبيه
    setupLogout();

    // 6. تفعيل تصغير/تكبير السايد بار (Sidebar Toggle)
    setupSidebarToggle();

    // 7. فحص رسائل الخطأ القادمة من السيرفر (Unauthorized)
    checkUrlMessages();
});

/**
 * وظيفة إخفاء العناصر بناءً على الرول
 */
function applyRolePermissions(role) {
    // تأكد من جلب الرول بشكل صحيح (حسب ما هو مخزن عندك usr_role أو userRole)
    const userRole = role || localStorage.getItem('userRole'); 

    if (userRole === 'admin') {
        // إذا كان أدمن: احذف كلاس الإخفاء تماماً
        // بهذه الطريقة يعود العنصر لتنسيقه الأصلي (flex, grid, inline-block)
        document.querySelectorAll('.admin-only').forEach(el => {
            el.classList.remove('admin-only');
        });
        
        console.log("Admin detected: All permissions granted.");
    } 
    else {
        // إذا كان محاسب أو غيره: امسح العناصر من جذورها للأمان
        document.querySelectorAll('.admin-only').forEach(el => {
            el.remove();
        });

        const forbiddenMenus = ['menu-teachers', 'menu-courses'];
        forbiddenMenus.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });
        
        console.log("Accountant detected: Restrictions applied.");
    }
}



/**
 * وظيفة الخروج بتأكيد SweetAlert
 */
function setupLogout() {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            Swal.fire({
                title: 'هل تريد الخروج؟',
                text: 'سيتم إنهاء الجلسة الحالية والعودة لصفحة الدخول.',
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: 'نعم، خروج',
                cancelButtonText: 'إلغاء',
                confirmButtonColor: '#d33',
                cancelButtonColor: '#3085d6',
                reverseButtons: true
            }).then((result) => {
                if (result.isConfirmed) {
                    localStorage.clear();
                    sessionStorage.clear();
                    window.location.href = '/Mulhem_Education_Center/logout';
                }
            });
        });
    }
}

/**
 * وظيفة تصغير وتكبير السايد بار
 */
function setupSidebarToggle() {
    const brandLogo = document.getElementById('brandLogo');
    const sidebar = document.getElementById('sidebar');
    const mainContent = document.getElementById('mainContent');

    if (brandLogo && sidebar) {
        brandLogo.addEventListener('click', () => {
            sidebar.classList.toggle('collapsed');
            if (mainContent) mainContent.classList.toggle('expanded');
            
            // حفظ الحالة ليبقى التصغير مفعلاً حتى بعد الريفرش
            localStorage.setItem('sidebar_collapsed', sidebar.classList.contains('collapsed'));
        });

        // استرجاع الحالة عند التحميل
        if (localStorage.getItem('sidebar_collapsed') === 'true') {
            sidebar.classList.add('collapsed');
            if (mainContent) mainContent.classList.add('expanded');
        }
    }
}

/**
 * وظيفة تحديد الرابط النشط
 */
function highlightActiveMenu() {
    const currentPath = window.location.pathname;
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href') === currentPath) {
            link.classList.add('active');
        }
    });
}

/**
 * وظيفة التقاط رسائل الخطأ من الرابط
 */
function checkUrlMessages() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('error') === 'unauthorized') {
        Swal.fire({
            icon: 'error',
            title: 'وصول ممنوع!',
            text: 'عذراً، ليست لك الصلاحية للوصول لهذا المكان. الرجاء مراجعة الأدمن.',
            confirmButtonText: 'فهمت',
            confirmButtonColor: '#e74c3c'
        });
        window.history.replaceState({}, document.title, window.location.pathname);
    }
}

// --- كود منع تعدد التبويبات (Single Tab Enforcement) ---

(function() {
    const tabId = Math.random().toString(36).substring(2, 15); // معرف فريد للتبويبة الحالية
    localStorage.setItem('active_tab_id', tabId);

    window.addEventListener('storage', (e) => {
        // إذا تغير الـ active_tab_id في تبويبة أخرى
        if (e.key === 'active_tab_id' && e.newValue !== tabId) {
            
            // تعطيل الصفحة الحالية فوراً لمنع التضارب
            document.body.innerHTML = ""; // مسح المحتوى تماماً
            document.body.style.backgroundColor = "#f8f9fa";
            
            Swal.fire({
                title: 'تنبيه: تبويبة أخرى قيد العمل',
                text: 'تم فتح البرنامج في نافذة أخرى. لا يمكن تشغيل أكثر من نافذة واحدة في نفس الوقت لحماية البيانات.',
                icon: 'warning',
                allowOutsideClick: false,
                allowEscapeKey: false,
                showConfirmButton: true,
                confirmButtonText: 'تحديث هذه التبويبة لتصبح هي الأساسية',
            }).then((result) => {
                if (result.isConfirmed) {
                    location.reload(); // إذا ضغط تحديث، تصبح هذه هي التبويبة النشطة
                }
            });
        }
    });
})();

// --- نهاية كود منع تعدد التبويبات ---