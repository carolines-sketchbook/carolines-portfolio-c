// Website box on the St. Laurence page.
// It scrolls by itself (see "stl-page-scroll" in styles.css). Click to open it large (on phones a
// tap pauses it), hold to pause it, drag to move it, and it carries on from the same spot after 5 seconds of inactivity.
// Letting go mid drag gives it a short glide. Hovering slows it to a stop until the mouse leaves.
document.addEventListener('DOMContentLoaded', () => {
    const IDLE_MS = 5000;
    const HOLD_MS = 180;     // touch: how long a press counts as a hold, not a page swipe
    const CLICK_MS = 350;    // a press longer than this is a hold, not a click
    const RAMP_MS = 900;     // ease back up to normal speed
    const SLOW_MS = 1200;    // slide to a stop on hover
    const TAP_SLOP = 8;
    const GLIDE_MS = 200;    // how quickly the glide fades out
    const GLIDE_MAX = 1.4;   // fastest glide, in px per ms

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

    let paused = false, gliding = false, hovering = false, viewing = false;
    let press = null, rate = 1, lastUse = -Infinity, idleTimer, rampFrame, glideFrame;

    const pause = () => {
        clearTimeout(idleTimer);
        cancelAnimationFrame(rampFrame);
        cancelAnimationFrame(glideFrame);
        gliding = false;
        paused = true;
        rate = 0;
        const list = anims();
        const now = list.length ? list[0].currentTime : 0;
        list.forEach(a => { a.pause(); a.playbackRate = 1; a.currentTime = now; });
    };
    // Change speed gradually (0 = stopped, 1 = normal), starting from the current speed
    const rampTo = (target, ms, done) => {
        cancelAnimationFrame(rampFrame);
        const list = anims();
        const from = rate;
        const start = performance.now();
        const step = time => {
            const k = Math.min(1, Math.max(0, (time - start) / ms));
            rate = from + (target - from) * k;
            list.forEach(a => { a.playbackRate = Math.max(0.01, rate); });
            if (k < 1) rampFrame = requestAnimationFrame(step);
            else if (done) done();
        };
        rampFrame = requestAnimationFrame(step);
    };
    const resume = () => {
        if (reduced.matches) return;
        if (paused) anims().forEach(a => { a.playbackRate = 0.01; a.play(); });
        paused = false;
        rampTo(1, RAMP_MS);
    };
    // Carry on once nobody is using it: not hovered, held or open large,
    // and 5 seconds after the last click, drag or key press
    const resumeWhenFree = () => {
        clearTimeout(idleTimer);
        if (hovering || press || viewing) return;
        idleTimer = setTimeout(resume, Math.max(0, lastUse + IDLE_MS - performance.now()));
    };
    const waitThenResume = () => {
        lastUse = performance.now();
        resumeWhenFree();
    };

    // Short slide after letting go of a drag. speed is in px per ms, positive = down the page
    const glide = speed => {
        let v = Math.max(-GLIDE_MAX, Math.min(GLIDE_MAX, speed));
        let p = position();
        let last = performance.now();
        const step = time => {
            const dt = Math.max(0, time - last);
            last = time;
            const fade = Math.exp(-dt / GLIDE_MS);
            p = Math.min(1, Math.max(0, p + v * GLIDE_MS * (1 - fade) / travel()));
            v *= fade;
            moveTo(p);
            gliding = Math.abs(v) > 0.01 && p > 0 && p < 1;
            if (gliding) glideFrame = requestAnimationFrame(step);
        };
        gliding = true;
        glideFrame = requestAnimationFrame(step);
    };

    // Opening is handled in lightbox.js. The box stays paused until the large view is closed.
    const open = () => {
        const opened = !box.dispatchEvent(new CustomEvent('website-open', { cancelable: true }));
        if (!opened) return;
        viewing = true;
        pause();
    };
    box.addEventListener('website-close', () => {
        viewing = false;
        waitThenResume();
    });

    // Hover (mouse only)
    box.addEventListener('pointerenter', e => {
        if (e.pointerType === 'touch') return;
        hovering = true;
        clearTimeout(idleTimer);
        if (!paused && !reduced.matches) rampTo(0, SLOW_MS, pause);
    });
    box.addEventListener('pointerleave', e => {
        if (e.pointerType === 'touch') return;
        hovering = false;
        resumeWhenFree();
    });

    // Press, hold and drag
    let holdTimer;

    const grab = () => {
        pause();
        press.active = true;
        press.fromY = press.y;
        press.fromP = position();
        press.trail = [];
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
        press = { id: e.pointerId, startY: e.clientY, startX: e.clientX, y: e.clientY, active: false,
                  time: e.timeStamp, caught: gliding, moved: false };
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
        if (Math.hypot(e.clientX - press.startX, e.clientY - press.startY) >= TAP_SLOP) press.moved = true;
        if (!press.active) return;
        moveTo(press.fromP - (press.y - press.fromY) / travel());
        press.trail.push({ y: press.y, t: e.timeStamp });
        while (e.timeStamp - press.trail[0].t > 100) press.trail.shift();
    });
    box.addEventListener('pointerup', e => {
        if (!press || e.pointerId !== press.id) return;
        const still = !press.moved;
        // A click that only catches the glide doesn't open the image
        const clicked = still && !press.caught && e.timeStamp - press.time < CLICK_MS;
        if (!press.active && still) grab();   // quick tap
        // Speed over the last moments of the drag; none if they stopped before letting go
        const trail = press.trail || [];
        const first = trail[0], end = trail[trail.length - 1];
        const moving = !still && trail.length > 1 && end.t > first.t && e.timeStamp - end.t < 60;
        release();
        if (moving && !reduced.matches) glide((first.y - end.y) / (end.t - first.t));
        if (clicked && e.pointerType !== 'touch') open();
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

    // Keyboard: arrows move it, space pauses it, enter opens it
    box.addEventListener('keydown', e => {
        if (e.key === 'Enter') { open(); return; }
        const step = { ArrowDown: 60, ArrowUp: -60, ' ': 0 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        pause();
        if (step) moveTo(position() + step / travel());
        waitThenResume();
    });
});
