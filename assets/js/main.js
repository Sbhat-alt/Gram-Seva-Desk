/**
 * Gram Panchayat Digital Complaint Portal — Main Frontend Script
 */
document.addEventListener('DOMContentLoaded', function () {
    // 1. Mobile Navigation Toggle
    const navToggle = document.getElementById('navToggle');
    const mainNav = document.getElementById('mainNav');

    if (navToggle && mainNav) {
        navToggle.addEventListener('click', function () {
            const isOpen = mainNav.classList.toggle('open');
            navToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });
    }

    // 2. Light / Dark Mode Theme Toggle
    const themeToggle = document.getElementById('themeToggle');
    const themeIcon = document.getElementById('themeIcon');
    const themeLabel = document.getElementById('themeLabel');

    function syncThemeButton() {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        if (themeIcon) themeIcon.innerHTML = isDark ? '&#9728;' : '&#9790;';
        if (themeLabel) themeLabel.textContent = isDark ? 'Light Mode' : 'Dark Mode';
    }

    syncThemeButton();

    if (themeToggle) {
        themeToggle.addEventListener('click', function () {
            const currentlyDark = document.documentElement.getAttribute('data-theme') === 'dark';
            const nextTheme = currentlyDark ? 'light' : 'dark';
            if (nextTheme === 'dark') {
                document.documentElement.setAttribute('data-theme', 'dark');
            } else {
                document.documentElement.removeAttribute('data-theme');
            }
            try {
                localStorage.setItem('gp_theme', nextTheme);
            } catch (e) {}
            syncThemeButton();
            window.dispatchEvent(new CustomEvent('gp-theme-change'));
        });
    }

    // 3. Dismissible Alert Banners
    document.querySelectorAll('.alert-close').forEach(function (btn) {
        btn.addEventListener('click', function () {
            const alertBox = btn.closest('.alert');
            if (alertBox) {
                alertBox.remove();
            }
        });
    });

    // 4. Image Upload Preview & Size Check (3 MB)
    document.querySelectorAll('input[type="file"][data-preview]').forEach(function (input) {
        input.addEventListener('change', function () {
            const previewId = input.getAttribute('data-preview');
            const previewBox = document.getElementById(previewId);
            if (!previewBox) return;

            const img = previewBox.querySelector('img');
            const file = input.files && input.files[0];

            if (!file) {
                previewBox.classList.add('hidden');
                if (img) img.src = '';
                return;
            }

            const maxBytes = 3 * 1024 * 1024;
            if (file.size > maxBytes) {
                alert('Selected image is larger than 3 MB. Please choose a smaller image.');
                input.value = '';
                previewBox.classList.add('hidden');
                return;
            }

            const reader = new FileReader();
            reader.onload = function (e) {
                if (img && e.target) {
                    img.src = e.target.result;
                    previewBox.classList.remove('hidden');
                }
            };
            reader.readAsDataURL(file);
        });
    });

    // 5. Live Confirm Password Match Check
    const confirmPwd = document.getElementById('confirm_password');
    const pwd = document.getElementById('password') || document.getElementById('new_password');
    if (confirmPwd && pwd) {
        const validateMatch = function () {
            if (confirmPwd.value && confirmPwd.value !== pwd.value) {
                confirmPwd.setCustomValidity('Passwords do not match.');
            } else {
                confirmPwd.setCustomValidity('');
            }
        };
        pwd.addEventListener('input', validateMatch);
        confirmPwd.addEventListener('input', validateMatch);
    }

    // 6. Password Show / Hide Toggle (Eye Icon)
    const eyeOpenSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    const eyeClosedSvg = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

    document.querySelectorAll('.password-toggle-btn').forEach(function (btn) {
        btn.innerHTML = eyeOpenSvg;
        btn.addEventListener('click', function () {
            const targetId = btn.getAttribute('data-target');
            const input = targetId ? document.getElementById(targetId) : btn.parentElement.querySelector('input');
            if (!input) return;
            const isHidden = input.type === 'password';
            input.type = isHidden ? 'text' : 'password';
            btn.innerHTML = isHidden ? eyeClosedSvg : eyeOpenSvg;
            btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
            btn.setAttribute('title', isHidden ? 'Hide password' : 'Show password');
        });
    });

    // 7. Role-Isolated Email Suggestions & Clear Leftover Autofill Across Citizen/Admin Switch
    document.querySelectorAll('form[data-login-role]').forEach(function (form) {
        const role = form.getAttribute('data-login-role');
        const emailInput = form.querySelector('input[type="email"]');
        const listId = emailInput ? emailInput.getAttribute('list') : null;
        const datalist = listId ? document.getElementById(listId) : null;
        const storageKey = 'gp_recent_emails_' + role;

        if (emailInput && !form.hasAttribute('data-has-posted-email')) {
            // Clear any browser cross-role autofill value on initial load
            setTimeout(function () {
                if (emailInput.getAttribute('data-initial-empty') === 'true' && !emailInput.dataset.userTyped) {
                    emailInput.value = '';
                }
            }, 50);
            emailInput.addEventListener('input', function () {
                emailInput.dataset.userTyped = '1';
            });
        }

        if (datalist) {
            try {
                const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
                const existing = new Set(Array.from(datalist.options).map(function (o) { return o.value.toLowerCase(); }));
                saved.forEach(function (em) {
                    if (em && !existing.has(em.toLowerCase())) {
                        const opt = document.createElement('option');
                        opt.value = em;
                        datalist.appendChild(opt);
                        existing.add(em.toLowerCase());
                    }
                });
            } catch (e) {}
        }

        form.addEventListener('submit', function () {
            if (!emailInput || !emailInput.value) return;
            try {
                const val = emailInput.value.trim().toLowerCase();
                if (!val) return;
                const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
                const next = [val].concat(saved.filter(function (x) { return x !== val; })).slice(0, 8);
                localStorage.setItem(storageKey, JSON.stringify(next));
            } catch (e) {}
        });
    });
});
