(() => {

    "use strict";

    const demo = document.getElementById("tracker-demo");

    if (!demo) return;

    const $ = id => document.getElementById(id);

    const STATUSES = [
        "Saved",
        "Applied",
        "Interview",
        "Offer",
        "Rejected"
    ];

    /* =========================================
       SAMPLE DATA
    ========================================= */

    const SAMPLE_RESUME =
        "Computer Engineering student with experience building " +
        "React and TypeScript interfaces. Developed Python and " +
        "FastAPI REST APIs, designed SQL databases and used Git " +
        "for version control. Built responsive HTML and CSS " +
        "pages and wrote unit tests.";

    const SKILLS = [

        ["React", /\breact\b/i],
        ["TypeScript", /\btypescript\b/i],
        ["JavaScript", /\bjavascript\b/i],
        ["Python", /\bpython\b/i],
        ["FastAPI", /\bfastapi\b/i],
        ["SQL", /\bsql\b/i],
        ["PostgreSQL", /\bpostgres(?:ql)?\b/i],
        ["Git", /\bgit\b/i],
        ["Docker", /\bdocker\b/i],
        ["REST APIs", /\brest(?:ful)?\s+apis?\b/i],
        ["Java", /\bjava\b/i],
        ["HTML", /\bhtml\b/i],
        ["CSS", /\bcss\b/i],
        ["Unit testing", /\bunit\s+test(?:s|ing)?\b/i],
        ["AWS", /\baws\b/i],
        ["CI/CD", /\bci\s*\/\s*cd\b/i],
        ["Machine learning", /\bmachine\s+learning\b/i],
        ["Node.js", /\bnode(?:\.js|js)\b/i],
        ["C++", /\bc\+\+/i]

    ];

    function dateAfter(days) {

        const date = new Date();

        date.setDate(date.getDate() + days);

        return [
            date.getFullYear(),
            String(date.getMonth() + 1).padStart(2, "0"),
            String(date.getDate()).padStart(2, "0")
        ].join("-");

    }

    function sampleApplications() {

        return [

            {
                id: 1,
                company: "Aster Labs",
                title: "Full-Stack Developer Intern",
                status: "Applied",
                deadline: dateAfter(12),
                description:
                    "Build responsive React and TypeScript applications " +
                    "and Python FastAPI REST APIs. Experience with " +
                    "PostgreSQL, Docker and Git is an asset."
            },

            {
                id: 2,
                company: "Northline Studio",
                title: "Software Engineering Intern",
                status: "Interview",
                deadline: dateAfter(5),
                description:
                    "Develop JavaScript and React interfaces, work " +
                    "with REST APIs, write unit tests and collaborate " +
                    "using Git."
            },

            {
                id: 3,
                company: "Spruce Digital",
                title: "AI Engineering Intern",
                status: "Saved",
                deadline: dateAfter(21),
                description:
                    "Build Python applications, explore machine " +
                    "learning workflows and deploy using Docker " +
                    "and AWS. Familiarity with SQL is helpful."
            },

            {
                id: 4,
                company: "Harbour Systems",
                title: "Backend Developer Intern",
                status: "Saved",
                deadline: dateAfter(18),
                description:
                    "Develop Java or Python services, design SQL " +
                    "databases and maintain CI/CD pipelines using Git."
            }

        ];

    }

    let applications = sampleApplications();
    let nextId = 5;
    let editingId = null;

    /* =========================================
       HELPER FUNCTIONS
    ========================================= */

    function createElement(tag, className, text) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;

    }

    function createButton(text, handler) {

        const button = createElement("button", "", text);

        button.type = "button";

        button.addEventListener("click", handler);

        return button;

    }

    function formatDate(value) {

        if (!value) return "No deadline";

        const date = new Date(value + "T00:00:00");

        return date.toLocaleDateString("en-CA", {

            month: "short",
            day: "numeric",
            year: "numeric"

        });

    }

    function feedback(message) {

        $("ait-feedback").textContent = message;

    }

    /* =========================================
       DASHBOARD STATISTICS
    ========================================= */

    function updateStatistics() {

        $("ait-total").textContent = applications.length;

        $("ait-applied").textContent =
            applications.filter(
                app => app.status === "Applied"
            ).length;

        $("ait-interviews").textContent =
            applications.filter(
                app => app.status === "Interview"
            ).length;

        $("ait-offers").textContent =
            applications.filter(
                app => app.status === "Offer"
            ).length;

    }

    /* =========================================
       APPLICATION CARDS
    ========================================= */

    function createApplicationCard(app) {

        const card = createElement("article", "tracker-card");

        const top = createElement("div", "tracker-card-top");

        const details = createElement("div");

        details.append(

            createElement("h4", "", app.title),

            createElement(
                "p",
                "tracker-company",
                app.company
            )

        );

        const statusSelect = createElement("select");

        statusSelect.setAttribute(
            "aria-label",
            `Status for ${app.title} at ${app.company}`
        );

        STATUSES.forEach(status => {

            const option = createElement(
                "option",
                "",
                status
            );

            option.value = status;

            statusSelect.appendChild(option);

        });

        statusSelect.value = app.status;
        statusSelect.dataset.status = app.status;

        statusSelect.addEventListener("change", () => {

            app.status = statusSelect.value;

            renderApplications();

            feedback("Application status updated.");

        });

        top.append(details, statusSelect);

        card.append(

            top,

            createElement(
                "p",
                "tracker-deadline",
                "Deadline: " + formatDate(app.deadline)
            ),

            createElement(
                "p",
                "tracker-description",
                app.description || "No job description provided."
            )

        );

        const actions = createElement(
            "div",
            "tracker-card-actions"
        );

        const analyzeButton = createButton(
            "Analyze match ↗",
            () => {

                $("ait-selected").value = String(app.id);

                analyzeResume();

                $("ait-analysis").scrollIntoView({

                    behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)"
                    ).matches ? "auto" : "smooth",

                    block: "nearest"

                });

            }
        );

        const editButton = createButton(
            "Edit",
            () => openApplicationForm(app)
        );

        const deleteButton = createButton(
            "Delete",
            () => {

                const confirmed = window.confirm(
                    `Delete ${app.title} at ${app.company}?`
                );

                if (!confirmed) return;

                applications = applications.filter(
                    application => application.id !== app.id
                );

                renderApplications();

                analyzeResume();

                feedback("Application deleted.");

            }
        );

        actions.append(
            analyzeButton,
            editButton,
            deleteButton
        );

        card.appendChild(actions);

        return card;

    }

    /* =========================================
       RENDER AND FILTER APPLICATIONS
    ========================================= */

    function renderApplications() {

        updateStatistics();

        const search = $("ait-search")
            .value
            .trim()
            .toLowerCase();

        const filter = $("ait-filter").value;

        const filtered = applications.filter(app => {

            const text = (
                app.company + " " +
                app.title + " " +
                app.description
            ).toLowerCase();

            const matchesSearch = text.includes(search);

            const matchesStatus =
                filter === "All" || app.status === filter;

            return matchesSearch && matchesStatus;

        });

        $("ait-list-info").textContent =
            `${filtered.length} of ${applications.length} applications`;

        const list = $("ait-applications");

        list.replaceChildren();

        if (!filtered.length) {

            list.appendChild(

                createElement(
                    "p",
                    "tracker-empty",
                    applications.length
                        ? "No applications match your filters."
                        : "No applications yet. Add an application to begin."
                )

            );

        } else {

            filtered.forEach(app => {

                list.appendChild(
                    createApplicationCard(app)
                );

            });

        }

        updateAnalysisOptions();

    }

    function updateAnalysisOptions() {

        const select = $("ait-selected");

        const previous = select.value;

        select.replaceChildren();

        applications.forEach(app => {

            const option = createElement(

                "option",
                "",
                `${app.title} · ${app.company}`

            );

            option.value = String(app.id);

            select.appendChild(option);

        });

        const stillExists = applications.some(
            app => String(app.id) === previous
        );

        if (stillExists) {

            select.value = previous;

        }

        $("ait-analyze").disabled =
            applications.length === 0;

    }

    /* =========================================
       ADD AND EDIT APPLICATION FORM
    ========================================= */

    function openApplicationForm(app = null) {

        editingId = app ? app.id : null;

        $("ait-dialog-title").textContent =
            app ? "Edit application" : "Add application";

        $("ait-company").setCustomValidity("");
        $("ait-title").setCustomValidity("");

        $("ait-company").value = app?.company || "";

        $("ait-title").value = app?.title || "";

        $("ait-status").value = app?.status || "Saved";

        $("ait-deadline").value = app?.deadline || "";

        $("ait-description").value =
            app?.description || "";

        $("ait-dialog").showModal();

    }

    $("ait-form").addEventListener("submit", event => {

        event.preventDefault();

        const company = $("ait-company").value.trim();

        const title = $("ait-title").value.trim();

        if (!company || !title) {

            const input = !company
                ? $("ait-company")
                : $("ait-title");

            input.setCustomValidity("Please enter a value.");

            input.reportValidity();

            return;

        }

        const isEditing = editingId !== null;

        const application = {

            id: editingId ?? nextId++,

            company,

            title,

            status: $("ait-status").value,

            deadline: $("ait-deadline").value,

            description: $("ait-description")
                .value
                .trim()

        };

        if (isEditing) {

            applications = applications.map(app =>

                app.id === editingId
                    ? application
                    : app

            );

        } else {

            applications.unshift(application);

        }

        $("ait-dialog").close();

        $("ait-search").value = "";
        $("ait-filter").value = "All";

        renderApplications();

        $("ait-selected").value =
            String(application.id);

        analyzeResume();

        feedback(
            isEditing
                ? "Application updated."
                : "Application added."
        );

        editingId = null;

    });

    ["ait-company", "ait-title"].forEach(id => {

        $(id).addEventListener("input", () => {

            $(id).setCustomValidity("");

        });

    });

    /* =========================================
       RESUME MATCHING DEMONSTRATION
    ========================================= */

    function resultGroup(title) {

        const group = createElement(
            "div",
            "tracker-result-group"
        );

        group.appendChild(
            createElement("h4", "", title)
        );

        return group;

    }

    function createSkillTags(skills, matched) {

        const container = createElement(
            "div",
            "tracker-skills"
        );

        skills.forEach(([name]) => {

            const tag = createElement(

                "span",

                matched
                    ? "tracker-skill matched"
                    : "tracker-skill",

                name

            );

            container.appendChild(tag);

        });

        if (!skills.length) {

            container.appendChild(

                createElement(
                    "p",
                    "tracker-helper",
                    "None identified."
                )

            );

        }

        return container;

    }

    function analyzeResume() {

        const results = $("ait-results");

        results.replaceChildren();

        const selectedId = Number(
            $("ait-selected").value
        );

        const application = applications.find(
            app => app.id === selectedId
        );

        const resume = $("ait-resume").value.trim();

        if (!application) {

            results.appendChild(

                createElement(
                    "p",
                    "tracker-empty",
                    "Add an application to analyze."
                )

            );

            return;

        }

        if (!application.description.trim() || !resume) {

            results.appendChild(

                createElement(
                    "p",
                    "tracker-empty",
                    "Enter both a job description and sample résumé."
                )

            );

            return;

        }

        const requiredSkills = SKILLS.filter(

            ([, pattern]) => pattern.test(
                application.description
            )

        );

        if (!requiredSkills.length) {

            results.appendChild(

                createElement(

                    "p",

                    "tracker-empty",

                    "No supported skill keywords were identified. " +
                    "Try adding technologies such as Python, React or SQL."

                )

            );

            return;

        }

        const matchedSkills = requiredSkills.filter(

            ([, pattern]) => pattern.test(resume)

        );

        const missingSkills = requiredSkills.filter(

            ([, pattern]) => !pattern.test(resume)

        );

        const score = Math.round(

            matchedSkills.length /
            requiredSkills.length * 100

        );

        /* MATCHING PERCENTAGE */

        const scoreContainer = createElement(

            "div",

            "tracker-score"

        );

        scoreContainer.append(

            createElement("strong", "", score + "%"),

            createElement(

                "span",

                "",

                `${matchedSkills.length} of ${requiredSkills.length} recognized skills`

            )

        );

        const progress = createElement(

            "div",

            "tracker-progress"

        );

        progress.setAttribute("role", "progressbar");
        progress.setAttribute("aria-label", "Skill alignment");
        progress.setAttribute("aria-valuemin", "0");
        progress.setAttribute("aria-valuemax", "100");
        progress.setAttribute("aria-valuenow", String(score));

        const fill = createElement(

            "div",

            "tracker-progress-fill"

        );

        fill.style.width = "0%";

        progress.appendChild(fill);

        results.append(scoreContainer, progress);

        requestAnimationFrame(() => {

            requestAnimationFrame(() => {

                fill.style.width = score + "%";

            });

        });

        /* MATCHED SKILLS */

        const matchedGroup = resultGroup("Matched skills");

        matchedGroup.appendChild(

            createSkillTags(matchedSkills, true)

        );

        results.appendChild(matchedGroup);

        /* MISSING SKILLS */

        const missingGroup = resultGroup(

            "Skills not found in résumé"

        );

        missingGroup.appendChild(

            createSkillTags(missingSkills, false)

        );

        results.appendChild(missingGroup);

        /* RESUME EVIDENCE */

        const evidenceGroup = resultGroup(

            "Résumé evidence"

        );

        const evidenceList = createElement(

            "ul",

            "tracker-evidence"

        );

        const sentences = resume.split(

            /(?<=[.!?])\s+|\n+/

        );

        matchedSkills.forEach(([name, pattern]) => {

            const evidence = sentences.find(

                sentence => pattern.test(sentence)

            );

            if (evidence) {

                evidenceList.appendChild(

                    createElement(

                        "li",

                        "",

                        `${name}: ${evidence.slice(0, 220)}`

                    )

                );

            }

        });

        if (!matchedSkills.length) {

            evidenceList.appendChild(

                createElement(

                    "li",

                    "",

                    "No matching evidence found."

                )

            );

        }

        evidenceGroup.appendChild(evidenceList);

        results.appendChild(evidenceGroup);

        /* RECOMMENDATIONS */

        const recommendations = resultGroup(

            "Recommendations"

        );

        const message = missingSkills.length

            ? "Review the following skills against your experience: " +
              missingSkills.map(([name]) => name).join(", ") +
              ". Include evidence only for skills you genuinely possess."

            : "Your résumé contains all recognized skill keywords. " +
              "Review the relevance and quality of your examples " +
              "before applying.";

        recommendations.appendChild(

            createElement(

                "p",

                "tracker-helper",

                message

            )

        );

        results.appendChild(recommendations);

    }

    /* =========================================
       EVENT LISTENERS
    ========================================= */

    $("ait-add").addEventListener(

        "click",

        () => openApplicationForm()

    );

    $("ait-cancel").addEventListener(

        "click",

        () => $("ait-dialog").close()

    );

    $("ait-search").addEventListener(

        "input",

        renderApplications

    );

    $("ait-filter").addEventListener(

        "change",

        renderApplications

    );

    $("ait-analyze").addEventListener(

        "click",

        analyzeResume

    );

    $("ait-selected").addEventListener(

        "change",

        analyzeResume

    );

    $("ait-resume").addEventListener("input", () => {

        $("ait-results").replaceChildren(

            createElement(

                "p",

                "tracker-helper",

                "Résumé updated. Select Analyze match to refresh your results."

            )

        );

    });

    $("ait-sample").addEventListener("click", () => {

        $("ait-resume").value = SAMPLE_RESUME;

        analyzeResume();

    });

    /* =========================================
       RESET DEMONSTRATION
    ========================================= */

    $("ait-reset").addEventListener("click", () => {

        applications = sampleApplications();

        nextId = 5;

        editingId = null;

        $("ait-search").value = "";

        $("ait-filter").value = "All";

        $("ait-resume").value = SAMPLE_RESUME;

        renderApplications();

        $("ait-selected").value = "1";

        analyzeResume();

        feedback("Demonstration reset.");

    });

    /* =========================================
       INITIALIZE DEMO
    ========================================= */

    $("ait-resume").value = SAMPLE_RESUME;

    renderApplications();

    analyzeResume();

})();