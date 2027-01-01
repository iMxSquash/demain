# Bank sync

Demain can receive the movements of your bank account through Enable Banking, with an application you register yourself.

## Connect a bank

1. In Settings, open **Bank sync** and follow the assistant once: it registers your application at Enable Banking.
2. Press **Connect a bank** and choose yours. Société Générale is the only one for now.
3. Read what is shared, continue to your bank and approve there. You come back to Demain by yourself.
4. For each account the bank shares, choose the account of Demain that receives its movements, or **Do not synchronise**. The movements start on the day of the last imported movement of that account, otherwise on its opening date. **Change the accounts**, on the Bank sync page, changes the choice later.

When Demain is open on `localhost`, the page of the return cannot open: copy its whole address and paste it in the field that Demain shows.

If Demain says that it no longer has the file of Enable Banking, for example after restoring a backup on another server, give it the file again. The file is never in a backup.

## Privacy

Opening these pages sends nothing. Enable Banking is only called when you check the application, continue to your bank or come back from it, and when the person who runs the server [checks what a bank returns](INSTALLATION.md#check-what-a-bank-returns).

Demain receives the movements and the balance of the accounts you chose. They stay on the server of the person who installed this instance. Enable Banking relays them, and nobody else receives them.

Connecting a bank sends Enable Banking the name of the bank, your language, the address of your Demain and the end of the access, 180 days later at most. You approve on the site or in the app of your bank: Demain never sees your password. It keeps the name, the currency and the last 4 characters of each account, never the whole account number.

## Terms

For personal use, on your own accounts only. The software is given without warranty, under its [licence](../LICENSE).
