/**
 * Pure HTML5 Canvas Charts for Admin Dashboard (Light & Dark Mode Aware)
 */
(function () {
    function getThemePalette() {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        return {
            grid: isDark ? '#334155' : '#E2E8F0',
            axisText: isDark ? '#94A3B8' : '#64748B',
            labelText: isDark ? '#CBD5E1' : '#475569',
            valueText: isDark ? '#F8FAFC' : '#0F172A',
            legendText: isDark ? '#E2E8F0' : '#1E293B',
            emptyDonut: isDark ? '#334155' : '#E2E8F0',
        };
    }

    function setupHiDPI(canvas) {
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.parentElement.getBoundingClientRect();
        const width = Math.max(280, Math.floor(rect.width));
        const height = parseInt(canvas.getAttribute('height') || '260', 10);

        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';

        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        return { ctx, width, height };
    }

    function drawBarChart(canvas) {
        let labels = [];
        let values = [];
        try {
            labels = JSON.parse(canvas.getAttribute('data-labels') || '[]');
            values = JSON.parse(canvas.getAttribute('data-values') || '[]');
        } catch (e) {
            return;
        }

        const t = getThemePalette();
        const { ctx, width, height } = setupHiDPI(canvas);
        ctx.clearRect(0, 0, width, height);

        const padLeft = 40;
        const padRight = 16;
        const padTop = 22;
        const padBottom = 64;
        const chartW = width - padLeft - padRight;
        const chartH = height - padTop - padBottom;

        const maxVal = Math.max(1, ...values);
        const steps = 4;

        ctx.font = '12px Segoe UI, system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        for (let i = 0; i <= steps; i++) {
            const val = Math.round((maxVal / steps) * i);
            const y = padTop + chartH - (chartH / steps) * i;
            ctx.strokeStyle = t.grid;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(padLeft, y);
            ctx.lineTo(width - padRight, y);
            ctx.stroke();

            ctx.fillStyle = t.axisText;
            ctx.fillText(String(val), padLeft - 8, y);
        }

        const count = labels.length || 1;
        const slotW = chartW / count;
        const barW = Math.min(42, Math.max(18, slotW * 0.56));
        const colors = ['#2563EB', '#3B82F6', '#16A34A', '#0EA5E9', '#22C55E', '#60A5FA', '#14B8A6'];

        labels.forEach(function (label, idx) {
            const val = values[idx] || 0;
            const barH = (val / maxVal) * chartH;
            const x = padLeft + idx * slotW + (slotW - barW) / 2;
            const y = padTop + chartH - barH;

            ctx.fillStyle = colors[idx % colors.length];
            const radius = Math.min(6, barW / 3, barH / 2);
            ctx.beginPath();
            if (barH > 0) {
                ctx.moveTo(x, y + barH);
                ctx.lineTo(x, y + radius);
                ctx.quadraticCurveTo(x, y, x + radius, y);
                ctx.lineTo(x + barW - radius, y);
                ctx.quadraticCurveTo(x + barW, y, x + barW, y + radius);
                ctx.lineTo(x + barW, y + barH);
                ctx.closePath();
                ctx.fill();
            }

            ctx.fillStyle = t.valueText;
            ctx.font = 'bold 12px Segoe UI, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(String(val), x + barW / 2, y - 4);

            ctx.fillStyle = t.labelText;
            ctx.font = '11px Segoe UI, system-ui, sans-serif';
            ctx.textBaseline = 'top';
            const words = String(label).split(' ');
            const centerX = x + barW / 2;
            if (words.length >= 2) {
                ctx.fillText(words[0], centerX, padTop + chartH + 8);
                ctx.fillText(words.slice(1).join(' '), centerX, padTop + chartH + 22);
            } else {
                ctx.fillText(label, centerX, padTop + chartH + 10);
            }
        });
    }

    function drawDonutChart(canvas) {
        let labels = [];
        let values = [];
        try {
            labels = JSON.parse(canvas.getAttribute('data-labels') || '[]');
            values = JSON.parse(canvas.getAttribute('data-values') || '[]');
        } catch (e) {
            return;
        }

        const t = getThemePalette();
        const { ctx, width, height } = setupHiDPI(canvas);
        ctx.clearRect(0, 0, width, height);

        const total = values.reduce(function (a, b) { return a + b; }, 0);
        const palette = {
            'Submitted': '#2563EB',
            'Under Review': '#D97706',
            'In Progress': '#0284C7',
            'Resolved': '#16A34A',
            'Rejected': '#DC2626'
        };

        const isNarrow = width < 380;
        const cx = isNarrow ? width / 2 : Math.min(130, width * 0.34);
        const cy = isNarrow ? height * 0.38 : height / 2;
        const outerR = Math.min(cx - 16, cy - 16, 86);
        const innerR = outerR * 0.56;

        if (total === 0) {
            ctx.fillStyle = t.emptyDonut;
            ctx.beginPath();
            ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
            ctx.arc(cx, cy, innerR, 0, Math.PI * 2, true);
            ctx.fill();

            ctx.fillStyle = t.axisText;
            ctx.font = '13px Segoe UI, system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('No Data', cx, cy);
            return;
        }

        let startAngle = -Math.PI / 2;
        labels.forEach(function (label, idx) {
            const val = values[idx] || 0;
            if (val <= 0) return;
            const sliceAngle = (val / total) * Math.PI * 2;
            ctx.fillStyle = palette[label] || '#64748B';
            ctx.beginPath();
            ctx.arc(cx, cy, outerR, startAngle, startAngle + sliceAngle);
            ctx.arc(cx, cy, innerR, startAngle + sliceAngle, startAngle, true);
            ctx.closePath();
            ctx.fill();
            startAngle += sliceAngle;
        });

        ctx.fillStyle = t.valueText;
        ctx.font = 'bold 20px Segoe UI, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(total), cx, cy - 6);
        ctx.fillStyle = t.axisText;
        ctx.font = '11px Segoe UI, system-ui, sans-serif';
        ctx.fillText('Total', cx, cy + 12);

        const legendX = isNarrow ? 16 : cx + outerR + 28;
        let legendY = isNarrow ? cy + outerR + 18 : Math.max(24, (height - labels.length * 28) / 2);

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        labels.forEach(function (label, idx) {
            const val = values[idx] || 0;
            const color = palette[label] || '#64748B';
            ctx.fillStyle = color;
            ctx.fillRect(legendX, legendY - 6, 12, 12);

            ctx.fillStyle = t.legendText;
            ctx.font = '12.5px Segoe UI, system-ui, sans-serif';
            ctx.fillText(label + ' (' + val + ')', legendX + 20, legendY);
            legendY += 28;
        });
    }

    function renderAllCharts() {
        const barCanvas = document.getElementById('categoryBarChart');
        if (barCanvas) drawBarChart(barCanvas);

        const donutCanvas = document.getElementById('statusDonutChart');
        if (donutCanvas) drawDonutChart(donutCanvas);
    }

    document.addEventListener('DOMContentLoaded', renderAllCharts);
    window.addEventListener('resize', renderAllCharts);
    window.addEventListener('gp-theme-change', renderAllCharts);
})();
