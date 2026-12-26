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
