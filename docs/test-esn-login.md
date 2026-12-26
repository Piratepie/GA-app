# Test the login with the real ESN Accounts

This starts an empty copy of the app on your own computer that uses the real ESN Accounts. You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and about fifteen minutes. [Issue 105](https://github.com/Piratepie/GA-app/issues/105) keeps track of what has been tested.

Real names and e-mail addresses end up in this copy. Only your computer can open it, it sends no e-mail to anybody, and the last step deletes everything.

**Never send anybody a password, or an address with `ticket=` in it.** Such an address is a temporary login code.

## Start

1. Open Docker Desktop and wait until the engine is running. If the [app with example accounts](./try-locally.md) is running, stop it first, because both use the same address.
2. Open a terminal. On Windows, press the Windows key, type **PowerShell** and press Enter.
3. Copy these two lines into it, one after the other. The first downloads one small file, the second starts the app. The first time takes a few minutes.

   ```bash
   curl.exe -O https://raw.githubusercontent.com/Piratepie/GA-app/main/compose.esn-login.yml
   docker compose -f compose.esn-login.yml up -d --wait --pull always
   ```

   On a Mac or Linux, type `curl` instead of `curl.exe`.

4. When the terminal lets you type again, open <http://localhost:3000> in a **private window** of Chrome, Edge or Firefox. Safari does not keep you signed in at this address.

Keep the terminal open for the steps below.

## Test 1: you

1. Choose **Sign in with ESN Accounts** and sign in.
2. Open your profile. Are your name, e-mail address, section and country right?
3. Write down two things: your **Username**, and the names of your roles in ESN Accounts, which are under **Your roles**.
4. Look at **Your roles** and **What you may do here**. Only somebody from the GA Chairing Team may have rights here that belong to running the assembly. If you are not in it, it must not say **Administrator**, and the menu must not show **Configurations**.
5. Switch off **Send me emails**. Sign out and sign in again. The switch must still be off: that shows you got the same account back, and not a second one.

You probably do not have to type your password the second time. That is normal: signing out of the app does not sign you out of ESN Accounts. **On a computer that others use, close all private windows too**, or the next person can come in as you.

## Test 2: you, as the first administrator

Whoever installs the app names its first administrator by username. This tests that. Do it even if test 1 already says **Administrator**.

1. In the same terminal, type this with your own username from test 1:

   ```powershell
   $env:ESN_USERNAME = "your-username"
   docker compose -f compose.esn-login.yml up -d --wait
   ```

   On a Mac or Linux, the first line is `export ESN_USERNAME="your-username"`.

2. Sign out of the app and sign in again. Your profile says **Administrator**, the menu shows **Configurations**, and **Send me emails** is still off.

## Test 3: others, only if they are with you

This copy only opens on your computer, so others have to sign in there themselves. Is nobody around? Skip this. They can do it on the real server before the release, which has to be tested anyway.

Good people to ask are somebody from a national board and somebody from a local section. For each of them:

1. Close all private windows and open a new one, so that they do not come in as you.
2. Let them sign in, and look away while they type their password.
3. Do steps 2 to 5 of test 1 with them. Somebody from a national board normally sees **National Boards** under **Your roles**, and somebody from a local board **Local Boards**. Neither of them may be an administrator.
4. Let them sign out, and close all private windows.

## What to report

For each person: what kind of role they have in ESN, the names of their roles in ESN Accounts, which are under **Your roles**, and whether everything was right. Leave out names, usernames and e-mail addresses. If something went wrong, add the message on the screen.

## Delete everything

```bash
docker compose -f compose.esn-login.yml down -v
```

This deletes this copy with all accounts in it. Other copies of the app on your computer stay.

## When something is wrong

| What you see                                                      | What it means                                                                                                                       |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| ESN Accounts says that the service is not allowed or not known    | It does not accept the exact address of the app. Report it.                                                                         |
| "ESN Accounts could not confirm who you are, or it took too long" | Try once more. If it comes back, report it.                                                                                         |
| "ESN Accounts does not answer at the moment"                      | The app cannot reach ESN Accounts. Check your internet connection, and whether a VPN or firewall is in the way. Then try once more. |
| Your section, country or roles are empty                          | ESN Accounts names them differently from what we expected. Report which ones.                                                       |
| You are not an administrator in test 2                            | The username is not exactly the one on your profile, or you did not sign in again.                                                  |
| `port is already allocated`                                       | Another copy of the app is running. Stop it, for example in Docker Desktop.                                                         |
| `cannot connect to the Docker daemon` or `//./pipe/docker_engine` | Docker Desktop is not running. Open it and wait until the engine is running.                                                        |
