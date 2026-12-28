// Website box on the St. Laurence page.
// It scrolls by itself (see "stl-page-scroll" in styles.css). Click or hold to pause it,
// drag to move it, and it carries on from the same spot after 6 seconds of inactivity.
document.addEventListener('DOMContentLoaded', () => {
    const IDLE_MS = 6000;
    const HOLD_MS = 180;     // touch: how long a press counts as a hold, not a page swipe
    const RAMP_MS = 900;     // ease back up to normal speed
    const TAP_SLOP = 8;

    const box = document.querySelector('.stl-website');
    if (!box) return;
    const img = box.querySelector('img');
    const thumb = box.querySelector('.stl-scrollbar span');
    if (!img || !thumb || !img.getAnimations) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const anims = () => [img, thumb]
        .map(el => el.getAnimations().find(a => /^stl-/.test(a.animationName)))
        .filter(Boolean);

    // How far down the page is (0 to 1) <-> point in the animation (0 to 1).
    // Mirrors the keyframe stops: ease in 5-13%, steady 13-87%, ease out 87-95%.
    const EDGE = 0.04878;
    const toTime = p => {
        if (p <= EDGE) return 0.05 + 0.08 * Math.sqrt(p / EDGE);
        if (p >= 1 - EDGE) return 0.95 - 0.08 * Math.sqrt((1 - p) / EDGE);
        return 0.13 + 0.74 * (p - EDGE) / (1 - 2 * EDGE);
    };
    const travel = () => Math.max(1, img.offsetHeight - box.clientHeight);
    const position = () => {
        const p = (box.getBoundingClientRect().top - img.getBoundingClientRect().top) / travel();
        return Math.min(1, Math.max(0, p));
    };
    const moveTo = p => {
        p = Math.min(1, Math.max(0, p));
        const list = anims();
        if (!list.length) return;
        const { duration } = list[0].effect.getTiming();
        const now = list[0].currentTime || 0;
        const lap = Math.floor(now / duration);
        const t = lap % 2 ? 1 - toTime(p) : toTime(p);   // odd laps run bottom to top
        list.forEach(a => { a.currentTime = (lap + t) * duration; });
    };

    let paused = false, idleTimer, rampFrame;

    const pause = () => {
        clearTimeout(idleTimer);
        cancelAnimationFrame(rampFrame);
        paused = true;
        const list = anims();
        const now = list.length ? list[0].currentTime : 0;
        list.forEach(a => { a.pause(); a.playbackRate = 1; a.currentTime = now; });
    };
    const resume = () => {
        paused = false;
        if (reduced.matches) return;
        const list = anims();
        list.forEach(a => { a.playbackRate = 0.01; a.play(); });
        const start = performance.now();
        const ramp = time => {
            const k = Math.min(1, Math.max(0.01, (time - start) / RAMP_MS));
            list.forEach(a => { a.playbackRate = k; });
            if (k < 1) rampFrame = requestAnimationFrame(ramp);
        };
        rampFrame = requestAnimationFrame(ramp);
    };
    const waitThenResume = () => {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(resume, IDLE_MS);
    };

    // Press, hold and drag
    let press = null, holdTimer;

    const grab = () => {
        pause();
        press.active = true;
        press.fromY = press.y;
        press.fromP = position();
        box.classList.add('is-grabbing');
    };
    const release = () => {
        clearTimeout(holdTimer);
        const wasActive = press && press.active;
        press = null;
        box.classList.remove('is-grabbing');
        if (wasActive) waitThenResume();
    };

    box.addEventListener('pointerdown', e => {
        if (press || !e.isPrimary || e.button !== 0) return;
        press = { id: e.pointerId, startY: e.clientY, startX: e.clientX, y: e.clientY, active: false };
        if (e.pointerType === 'touch' && !paused) {
            holdTimer = setTimeout(() => { if (press) grab(); }, HOLD_MS);
        } else {
            grab();
        }
        if (e.pointerType !== 'touch') box.setPointerCapture(e.pointerId);
    });
    box.addEventListener('pointermove', e => {
        if (!press || e.pointerId !== press.id) return;
        press.y = e.clientY;
        if (press.active) moveTo(press.fromP - (press.y - press.fromY) / travel());
    });
    box.addEventListener('pointerup', e => {
        if (!press || e.pointerId !== press.id) return;
        const still = Math.hypot(e.clientX - press.startX, e.clientY - press.startY) < TAP_SLOP;
        if (!press.active && still) grab();   // quick tap
        release();
    });
    ['pointercancel', 'lostpointercapture'].forEach(type => box.addEventListener(type, e => {
        if (press && e.pointerId === press.id) release();
    }));

    // Touch: only hold the page still while the design is being dragged. At the very top or
    // bottom, a swipe that can't move the design any further scrolls the page as normal.
    box.addEventListener('touchmove', e => {
        if (!press || !press.active || !e.cancelable) return;
        if (!press.dragging) {
            const dy = e.touches[0].clientY - press.startY;
            if ((dy > 0 && press.fromP <= 0.001) || (dy < 0 && press.fromP >= 0.999)) return;
            press.dragging = true;
        }
        e.preventDefault();
    }, { passive: false });
    box.addEventListener('contextmenu', e => { if (press && press.active) e.preventDefault(); });
    box.addEventListener('dragstart', e => e.preventDefault());

    // Keyboard: arrows move it, space pauses it
    box.addEventListener('keydown', e => {
        const step = { ArrowDown: 60, ArrowUp: -60, ' ': 0 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        pause();
        if (step) moveTo(position() + step / travel());
        waitThenResume();
    });
});
