# Connect Google Tasks and Calendar

Hourwood has no server, so it signs in to Google with a client ID that you
create once. It is free. A client ID is not a password: it only works on the
addresses you list in step 4.

1. **Project.** Open <https://console.cloud.google.com/projectcreate>, name
   it `Hourwood` and press **Create**. Make sure it is the selected project
   at the top of the page.
2. **Turn on the API.** Open
   <https://console.cloud.google.com/apis/library/tasks.googleapis.com> and
   press **Enable**.
3. **Sign-in screen.** Open <https://console.cloud.google.com/auth/overview>
   and press **Get started**. App name `Hourwood`, your email address as
   support and contact email, audience **External**, then **Create**. Next,
   open **Audience**, and under **Test users** add the Google account whose
   tasks you want to sync.
4. **Client ID.** Open **Clients → Create client**. Application type
   **Web application**. Under **Authorized JavaScript origins** press
   **Add URI** and enter exactly `https://vincentd-code.github.io` (no path
   and no slash at the end). For a local dev server add its address too, such
   as `http://localhost:5173`. Leave redirect URIs empty and press **Create**.
5. **Hourwood.** Copy the client ID (it ends in
   `.apps.googleusercontent.com`) into **Settings → Google** and press
   **Save**, then **Sync Google**. You don't need the client secret; never
   paste it anywhere.

6. **Calendar (optional).** Open
   <https://console.cloud.google.com/apis/library/calendar-json.googleapis.com>
   and press **Enable** (same project). Then turn on **Google Calendar** in
   **Settings → Google** and press **Sync Google**. Google asks for access
   once more; tick every box.

Google may warn that it hasn't verified the app. That is because it is your
own private project; continue if the app name is yours. Tick the Google Tasks
permission if it is offered as a checkbox.

## If it doesn't work

- **`origin_mismatch`**: the address in step 4 doesn't match the one in the
  address bar. Changes can take a few minutes to arrive.
- **Access blocked / access denied**: the account isn't a test user (step 3).
- **Google said no (403)**: the API is not enabled (step 2 for Tasks, step 6
  for Calendar).
- **The window was blocked**: allow pop-ups for the site.

To take the access away later: **Disconnect** in Settings, or
<https://myaccount.google.com/permissions>.

What syncs and what doesn't: [product/tasks.md](product/tasks.md#google-tasks).
