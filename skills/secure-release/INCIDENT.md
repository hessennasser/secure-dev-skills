# Incident

Work in this order. Keep a timeline from the first minute: time, what was seen, what was done, by whom. Write what is known apart from what is guessed.

1. **Tell the owner now,** in plain words: what is known, what is not, and the first decision they need to make.
2. **Save the evidence** before changing anything that would erase it: logs, a snapshot of the machine, the list of sessions, keys and processes.
3. **Stop the loss** with the smallest action that works: revoke the key, end the sessions, turn the feature off, take the server off the network. Actions on a live system wait for the owner's yes; prepare the exact command so that the yes is quick.
4. **Leaked secret:** make a new one, put it in place, stop the old one, then read what the old one was used for. Removing it from git does not make it secret again.
5. **Find the way in** from the evidence, and what the attacker could reach with it. When it cannot be shown that data was untouched, say so.
6. **Close it:** the cause, the same mistake elsewhere, and anything left behind (accounts, keys, scheduled jobs, changed files). A machine someone controlled is rebuilt, not cleaned.
7. **Tell the people affected.** Many laws give a short time to report a leak of personal data. Name the laws that may apply and send the owner to a lawyer for the decision. Draft the message; they send it.
8. **Come back** from a known good version and watch closely.
9. **Learn:** what let it in, what would have shown it sooner, and one test or alert for each.

Everything stays on the owner's own systems. Going after the attacker's machines or accounts is for the police and the provider's abuse team.
