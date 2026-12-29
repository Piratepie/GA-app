# The newer login of ESN Accounts (OAuth)

ESN Accounts has two ways to sign in: the older one, called CAS, and a newer one, called OAuth. The app always has the older one. You can switch on the newer one next to it. **You do not have to:** if you change nothing, everything keeps working as it did.

> **Not tested with the real ESN Accounts yet.** It was built from a [description by ESN Hungary](https://github.com/ESN-Hungary/esnscope) and tested with a practice server. Do the test below before you tell people about it.

## What you need

A **client ID** and a **client secret**: a sort of username and password for your installation. The people who manage ESN Accounts give them out, for each installation separately. Send them this address, with your own domain:

```text
https://<your domain>/api/v1/auth/oauth/callback
```

They have to register it exactly like that. Ask for the scope `oauth2_access_to_profile_information`.

## Switch it on

1. Make a backup with `./backup.sh`.
2. Open the file `.env` on your server and fill in the two lines. If they are not there, add them:

   ```bash
   OAUTH_CLIENT_ID='the client ID'
   OAUTH_CLIENT_SECRET='the client secret'
   ```

   If your `docker-compose.yml` does not mention `OAUTH_CLIENT_ID`, take the new one from the `deploy` folder first.

3. Run `docker compose up -d`.

On the login page, **Sign in with ESN Accounts** now uses the newer login. Below it is a link, **Use the older sign-in**. To switch it off again, empty the two lines and run `docker compose up -d`. Nobody loses their account.

Never send the client secret by chat or e-mail, and never put it on GitHub.

## Test it before you tell people

Do this with two people who have used the app before, of whom one is not an administrator.

1. Sign in with **Use the older sign-in**, and look at your **username**, section and country on your profile. Sign out.
2. Sign in with the button **Sign in with ESN Accounts**. You should come back to the same account: the same username, section and country.
3. If the username is different, or you got a new empty account, **switch the newer login off** and [report it](https://github.com/Piratepie/GA-app/issues). The app counts on ESN Accounts giving the same username in both.
4. Ask the people who manage ESN Accounts one question: "Is `preferred_username` the ESN Accounts username, and can nobody change it to somebody else's?" The answer must be yes. The app uses it the first time somebody signs in, also for administrators and voters whose username you typed in beforehand.

## Give roles their rights

The two logins use different names for the same role. The older one says `National.regularBoardMember`, the newer one `NL:country-regular_board_member`. The app recognises both. The [ESN Accounts roles mapping](https://docs.google.com/spreadsheets/d/e/2PACX-1vRdzqFX1zRyOoAZxsrAWYxEuE0xs_0hX-8Jk10yAwEeC-WE81W2orTtkYjCPH-lrBsGu_lB-bbzlaKf/pubhtml#gid=550063508) lists the codes by scope. It describes ESN Accounts, not permissions in the GA app.

The General Assembly membership code `BODY:ga` is not a Chairing Team position. The recognised positions use `BODY:ga-chair`, `BODY:ga-administrator` and `BODY:ga-secretary`. The table crosses the OAuth suffixes for the two international vice presidents; both already resolve to the same Board group, so this does not change GA permissions.

**Nobody has seen these names in a real login yet.** The description by ESN Hungary gives them another form, such as `NATIONAL_ORGANISATION:president`, and the app gives no rights for a name it does not know. So check it, also for the GA Chairing Team, whose members are administrators because of their role. Rights that you gave to a person by name always stay.

1. Ask somebody with the role to sign in with the newer login. Their profile shows how ESN Accounts names their roles.
2. If they miss their rights, check the exact role code OAuth returned and its scope. Ask the maintainers to compare it with `ESN_DEFAULT_ROLE_MAP`. Do not grant the missing permissions to a broader group just to make the test pass.

For an installation that still has an older mapping, ask the maintainers to compare it with the current defaults and keep any valid local overrides.

## Section and country

The newer login does not tell the app somebody's section and country. People who used the older sign-in before keep theirs. For somebody new they are empty, until they use the older sign-in once. If you only allow some countries or sections, new people have to do that first; the app tells them.

## When something is wrong

`docker compose logs app` shows the reason after "OAuth login failed".

| In the log                                  | What to do                                                                                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `invalid_client`                            | The client ID or secret is wrong.                                                                                                           |
| `invalid_grant`                             | The address registered at ESN Accounts is not exactly the one above, or somebody reloaded the page.                                         |
| `The login was not started in this browser` | It took longer than ten minutes, cookies are blocked, or somebody had two login pages open. Try again.                                      |
| `OAUTH_EMAIL_UNVERIFIED`                    | ESN Accounts did not say that the e-mail address is confirmed. The app needs that, because voting seats are linked by e-mail address.       |
| `OAUTH_ACCOUNT_CONFLICT`                    | The username exists in the app with another e-mail address, or belongs to another person. Using the older sign-in once updates the address. |
| `OAUTH_ORIGIN_UNKNOWN`                      | See "Section and country" above.                                                                                                            |
| `The profile lacks something`               | ESN Accounts answers differently from what we expected. Please [report it](https://github.com/Piratepie/GA-app/issues), with that line.     |
