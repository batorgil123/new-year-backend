# Company Outlook sign-in: Microsoft Entra setup

For the IT admin. This registers the MCSTechNight Show app in Microsoft Entra ID so
employees sign in with their company Outlook account. It takes about 10 minutes.

## How it works

1. The player taps **"Outlook-оор нэвтрэх"**. The browser goes to Microsoft's sign-in page
   (authorization code flow with PKCE, the standard for single-page apps).
2. Microsoft sends the browser back to the app with an **ID token**: who signed in, signed by Microsoft.
3. The app's API checks that token: Microsoft's signature, our tenant, our app, not expired,
   and the email domain is on the allowed list. Then it starts the player's session.

The app only reads the player's name and email. It needs **no client secret** and **no admin
consent for extra permissions**.

## 1. Register the app

Entra admin center → **Identity → Applications → App registrations → New registration**

| Field | Value |
|---|---|
| Name | `MCSTechNight Show` |
| Supported account types | **Accounts in this organizational directory only** (single tenant) |
| Redirect URI | Platform **Single-page application (SPA)**, URI below |

Redirect URIs (add each under **Authentication → Single-page application**):

- Local development: `http://localhost:3000`
- Production: `https://<the app's public address>` (no trailing slash)

Choose **Single-page application**, not **Web**. A "Web" redirect expects a client secret,
which this app doesn't use.

## 2. Token settings

**Authentication** page:

- Leave **Access tokens** and **ID tokens** under "Implicit grant" **unticked**. The SPA platform
  uses the code flow with PKCE.
- Under **Advanced settings**, leave "Allow public client flows" at **No**.

**Token configuration → Add optional claim → ID → `email`**. This is optional: the app falls back to
`preferred_username` (the sign-in address), which is the Outlook address for our accounts.

**API permissions**: the default `Microsoft Graph → User.Read` is enough. The app only asks
for `openid profile email`.

## 3. Who can sign in (recommended)

**Enterprise applications → MCSTechNight Show → Properties → Assignment required? → Yes**,
then under **Users and groups** add the employee group. Only that group can sign in. The API
also refuses addresses outside `ALLOWED_EMAIL_DOMAINS`.

## 4. Send these values to the developers

From the app's **Overview** page:

| Value | Where it goes |
|---|---|
| **Directory (tenant) ID** | `ENTRA_TENANT_ID` (API) |
| **Application (client) ID** | `ENTRA_CLIENT_ID` (API) |
| Company email domains | `ALLOWED_EMAIL_DOMAINS` (API), comma-separated, e.g. `mcst.mn` |

Only the API is configured. The web app fetches the two IDs from the API when the login screen
opens, so the same web build works locally and in every environment. The IDs are identifiers,
not secrets, and the browser sees them by design. In Azure they go in through the Bicep
deployment as app settings, like the other environment values.

## 5. Check it works

1. Open the app, tap **"Outlook-оор нэвтрэх"**, sign in with a company account. The city screen opens.
2. Sign in with a personal Microsoft account: Microsoft refuses it (single tenant).
3. Error **"Зөвхөн байгууллагын Outlook хаягаар нэвтэрнэ"**: the account's domain is missing from `ALLOWED_EMAIL_DOMAINS`.
4. Error **"Microsoft нэвтрэлт тохируулагдаагүй байна"**: one of the API's three `ENTRA_*`/domain values is empty.
