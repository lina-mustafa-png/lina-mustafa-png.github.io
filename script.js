const copyButton = document.getElementById("copy-email");
const copyStatus = document.getElementById("copy-status");

if (copyButton && copyStatus) {

    copyButton.addEventListener("click", async function () {

        const email = copyButton.dataset.email;

        try {

            if (navigator.clipboard && window.isSecureContext) {

                await navigator.clipboard.writeText(email);

            } else {

                const input = document.createElement("textarea");

                input.value = email;
                input.style.position = "fixed";
                input.style.opacity = "0";

                document.body.appendChild(input);
                input.select();

                const copied = document.execCommand("copy");

                input.remove();

                if (!copied) {
                    throw new Error("Copy unavailable");
                }
            }

            copyStatus.textContent = "Email copied!";

        } catch {

            copyStatus.textContent =
                "Unable to copy automatically. Please select the email address.";

        }

    });

}


// =====================================
// PORTFOLIO ANIMATIONS
// =====================================

(() => {

    document.documentElement.classList.add("motion-enabled");

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    const finePointer = window.matchMedia(
        "(hover: hover) and (pointer: fine)"
    );

    // ---------------------------------
    // Scrolling progress indicator
    // ---------------------------------

    const header = document.querySelector(".site-header");

    if (header) {

        const progressBar = document.createElement("div");

        progressBar.className = "scroll-progress";
        progressBar.setAttribute("aria-hidden", "true");

        header.appendChild(progressBar);

        let framePending = false;

        function updateProgress() {

            const scrollableHeight =
                document.documentElement.scrollHeight
                - window.innerHeight;

            const progress = scrollableHeight > 0
                ? window.scrollY / scrollableHeight
                : 0;

            progressBar.style.transform =
                `scaleX(${Math.min(1, Math.max(0, progress))})`;

            framePending = false;
        }

        function requestProgressUpdate() {

            if (!framePending) {

                framePending = true;

                requestAnimationFrame(updateProgress);
            }
        }

        window.addEventListener(
            "scroll",
            requestProgressUpdate,
            { passive: true }
        );

        window.addEventListener("resize", requestProgressUpdate);

        updateProgress();
    }

    // ---------------------------------
    // Pause / resume the moving text
    // ---------------------------------

    const ticker = document.querySelector(".motion-strip");
    const tickerButton = document.querySelector(".ticker-toggle");

    if (ticker && tickerButton) {

        tickerButton.addEventListener("click", () => {

            const paused = ticker.classList.toggle("is-paused");

            tickerButton.textContent = paused ? "▶" : "Ⅱ";

            tickerButton.setAttribute(
                "aria-label",
                paused ? "Resume moving text" : "Pause moving text"
            );
        });
    }

    // Skip decorative animations for reduced motion

    if (reducedMotion.matches) {
        return;
    }

    // ---------------------------------
    // Reveal content while scrolling
    // ---------------------------------

    if ("IntersectionObserver" in window) {

        const revealElements = document.querySelectorAll(`
            .section-heading,
            .project-card,
            .skill-card,
            .portrait,
            .about-copy,
            .contact-block
        `);

        const revealObserver = new IntersectionObserver(

            (entries, observer) => {

                entries.forEach(entry => {

                    if (entry.isIntersecting) {

                        const element = entry.target;

                        element.classList.add("is-visible");

                        observer.unobserve(element);

                        setTimeout(() => {

                            element.style.setProperty(
                                "--reveal-delay", "0ms"
                            );

                        }, 1000);
                    }
                });
            },

            {
                threshold: 0.12
            }
        );

        revealElements.forEach(element => {

            element.classList.add("reveal-item");

            const siblings = Array.from(
                element.parentElement.children
            );

            const index = siblings.indexOf(element);

            element.style.setProperty(
                "--reveal-delay",
                `${Math.min(index, 3) * 90}ms`
            );

            revealObserver.observe(element);
        });
    }

    // Cursor interactions on desktop only

    if (!finePointer.matches) {
        return;
    }

    // ---------------------------------
    // Interactive hero typography
    // ---------------------------------

    const hero = document.querySelector(".hero");
    const name = document.querySelector(".animated-name");

    if (hero && name) {

        hero.addEventListener("pointermove", event => {

            if (reducedMotion.matches) return;

            const rect = hero.getBoundingClientRect();

            const x = (
                (event.clientX - rect.left) / rect.width - 0.5
            ) * 14;

            const y = (
                (event.clientY - rect.top) / rect.height - 0.5
            ) * 10;

            name.style.setProperty("--hero-x", `${x}px`);
            name.style.setProperty("--hero-y", `${y}px`);

        });

        hero.addEventListener("pointerleave", () => {

            name.style.setProperty("--hero-x", "0px");
            name.style.setProperty("--hero-y", "0px");

        });
    }

    // ---------------------------------
    // Interactive 3D project cards
    // ---------------------------------

    const projectCards = document.querySelectorAll(".project-card");

    projectCards.forEach(card => {

        const preview = card.querySelector(".project-preview");

        card.addEventListener("pointermove", event => {

            if (reducedMotion.matches) return;

            const rect = card.getBoundingClientRect();

            const x = (event.clientX - rect.left) / rect.width;
            const y = (event.clientY - rect.top) / rect.height;

            const rotateX = (0.5 - y) * 7;
            const rotateY = (x - 0.5) * 7;

            card.style.setProperty(
                "--rotate-x",
                `${rotateX}deg`
            );

            card.style.setProperty(
                "--rotate-y",
                `${rotateY}deg`
            );

            if (preview) {

                const previewRect = preview.getBoundingClientRect();

                const mouseX =
                    (event.clientX - previewRect.left)
                    / previewRect.width * 100;

                const mouseY =
                    (event.clientY - previewRect.top)
                    / previewRect.height * 100;

                preview.style.setProperty(
                    "--mouse-x",
                    `${mouseX}%`
                );

                preview.style.setProperty(
                    "--mouse-y",
                    `${mouseY}%`
                );
            }
        });

        card.addEventListener("pointerleave", () => {

            card.style.setProperty("--rotate-x", "0deg");
            card.style.setProperty("--rotate-y", "0deg");

        });
    });

})();
