(function () {
    const AUDIT_DB_CONFIG = {
        apiKey: "AIzaSyB5pEukP78Y_bOPcTiPwvOej0zaGePwTeI",
        authDomain: "today-2d146.firebaseapp.com",
        databaseURL: "https://today-2d146-default-rtdb.firebaseio.com",
        projectId: "today-2d146"
    };

    let auditDb = null;

    function ensureAuditDb() {
        try {
            if (auditDb) return auditDb;
            if (typeof firebase === 'undefined' || !firebase.database) return null;

            const existingApp = firebase.apps.find(app => app.name === 'AuditLogApp');
            const auditApp = existingApp || firebase.initializeApp(AUDIT_DB_CONFIG, 'AuditLogApp');
            auditDb = auditApp.database();
            return auditDb;
        } catch (e) {
            return null;
        }
    }

    function getCurrentPageName() {
        const path = window.location.pathname || '';
        const fileName = path.split('/').pop();
        return fileName || 'all.html';
    }

    function formatNow() {
        const now = new Date();
        const datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const timePart = now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
        return `${datePart} ${timePart}`;
    }

    // الدالة الأساسية لتسجيل أي حركة نصية واضحة في الخلفية
    window.logAction = function (message, customActor) {
        try {
            const cleanMessage = String(message || '').trim();
            if (!cleanMessage) return;

            const db = ensureAuditDb();
            if (!db) return;

            const actor = (
                customActor ||
                localStorage.getItem('clinic_user_name') ||
                (firebase.auth && firebase.auth().currentUser && firebase.auth().currentUser.email) ||
                'مستخدم'
            ).trim();

            const role = localStorage.getItem('clinic_user_role') || 'unknown';
            const page = getCurrentPageName();

            db.ref('system_audit_logs').push({
                actor: actor,
                role: role,
                message: cleanMessage,
                page: page,
                dateTime: formatNow(),
                timestamp: Date.now()
            }).catch(() => {});
        } catch (e) {}
    };

    // تسجيل تلقائي خفيف عند فتح صفحة بعد تسجيل الدخول
    document.addEventListener('DOMContentLoaded', function () {
        const page = getCurrentPageName();
        if (page === 'log.html') return;

        setTimeout(() => {
            const actor = localStorage.getItem('clinic_user_name');
            const role = localStorage.getItem('clinic_user_role');
            if (actor && role) {
                window.logAction(`تم فتح صفحة ${page} بواسطة ${actor}`);
            }
        }, 1200);
    });
})();
