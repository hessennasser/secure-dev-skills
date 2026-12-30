const ledger = document.querySelector('.ledger');
const choices = ledger.querySelectorAll('.switch button');
for (const choice of choices) choice.addEventListener('click', () => {
    if (ledger.dataset.rules === choice.value) return;
    ledger.dataset.rules = choice.value;
    ledger.classList.add('turned');
    for (const other of choices) other.setAttribute('aria-pressed', String(other === choice));
});
for (const button of document.querySelectorAll('.command button')) button.addEventListener('click', async () => {
    const label = button.dataset.label ??= button.textContent;
    try {
        await navigator.clipboard.writeText(button.previousElementSibling.textContent);
        button.textContent = button.dataset.done;
    } catch {
        getSelection().selectAllChildren(button.previousElementSibling);
        button.textContent = button.dataset.failed;
    }
    setTimeout(() => { button.textContent = label; }, 2000);
});
