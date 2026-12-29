// =========================
// Accordion (Strength Cards)
// =========================

const accordions = document.querySelectorAll(".accordion");

accordions.forEach((button) => {

    button.addEventListener("click", () => {

        const panel = button.nextElementSibling;

        const isOpen = panel.style.display === "block";

        // 다른 카드 닫기
        document.querySelectorAll(".panel").forEach((p) => {
            p.style.display = "none";
        });

        document.querySelectorAll(".accordion").forEach((b) => {
            b.classList.remove("active");
        });

        // 현재 카드 열기
        if (!isOpen) {
            panel.style.display = "block";
            button.classList.add("active");
        }

    });

});



// =========================
// Keyboard Support
// =========================

accordions.forEach((button) => {

    button.addEventListener("keydown", (event) => {

        if (event.key === "Enter" || event.key === " ") {

            event.preventDefault();

            button.click();

        }

    });

});



// =========================
// Navbar Active Effect
// =========================

const navLinks = document.querySelectorAll(".navbar a");

navLinks.forEach((link) => {

    link.addEventListener("click", () => {

        navLinks.forEach((item) => item.classList.remove("active"));

        link.classList.add("active");

    });

});



// =========================
// Smooth Fade-in
// =========================

const sections = document.querySelectorAll(".section");

const observer = new IntersectionObserver((entries) => {

    entries.forEach((entry) => {

        if (entry.isIntersecting) {

            entry.target.style.opacity = "1";
            entry.target.style.transform = "translateY(0px)";

        }

    });

}, {

    threshold: 0.15

});

sections.forEach((section) => {

    section.style.opacity = "0";
    section.style.transform = "translateY(30px)";
    section.style.transition = "all .8s ease";

    observer.observe(section);

});