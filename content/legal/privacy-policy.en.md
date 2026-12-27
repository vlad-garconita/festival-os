# Privacy Policy – FESTIVAL OS (demo)

**Last updated:** 27 December 2026

> **This is a demo. Please do not enter real personal data.**
> Information you submit can be seen by other people. There are no password-protected accounts, and photos can be opened by anyone who has their link. Use made-up names, reports and images only.

## 1. Who we are

FESTIVAL OS is a prototype of an operations platform for festival organisers, built by the **FESTIVAL OS team**. The team is responsible for the data processed in this demo.

Contact: **festivalos.team@gmail.com**

The demo uses fictional festival data. It is not connected to the real systems of any festival, and it is not intended for anyone under 16.

## 2. What data the demo uses

| Data | What it includes |
|---|---|
| **Session** | The name you type (up to 30 characters), your role, and your department or team. We do not ask for an email address, phone number or password. |
| **Incident reports** | Title, description, category, severity, zone, time, status and the name of the person reporting |
| **Photos** | Images you attach to a report |
| **Location** | An optional pin on the festival map, placed by hand or from your phone's GPS when you press the button |
| **Activity log** | Actions taken on incidents, with the time, team and name of the person who took them |
| **Voice calls** | Participants' names, roles and teams, when they joined, whether their microphone is on, and network data, including IP addresses |
| **Bracelet scans** | The serial number of the NFC chip. If the scan is linked to an incident, the log also records the bracelet code, reason, team, time and name of the person who scanned it. |
| **Technical data** | IP address and request data needed to run the site. Our server logs contain a shortened, hashed form of the IP address, the page requested, the result and sometimes the ID and severity of an incident. |

**Location.** The app does not track your position live. Only the point on the festival map is sent with a report, not your GPS latitude and longitude. If the map is linked to a real place, that point may still correspond fairly precisely to a real position.

**Bracelets.** The visitor profiles shown after a scan (name, age, ticket, access and medical details) are fictional and built into the app. The app reads only the chip's serial number, not its contents.

**Health information.** Please do not include real information about anyone's health in reports, photos or calls.

## 3. Why we use it

We use this data to run and demonstrate the app: to show and coordinate incidents, connect calls, keep the activity log, work offline and keep the service secure.

Our legal basis is our legitimate interest in demonstrating and securing the prototype (Art. 6(1)(f) GDPR). Location, microphone and NFC access are optional, and your device or browser controls these permissions. You can refuse them or turn them off in its settings.

## 4. Who can see the data

- **Other people using the demo.** Roles are chosen freely and are not verified, so role limits in the interface do not protect the data.
- **People outside the app.** Reports and the activity log can be read by anyone who uses the site's public database key. Photos can be opened by anyone with their link.
- **Call participants.** Calls are intended for the director, managers and teams sent to an incident, but this limit applies only in the interface. Participants' devices may see each other's IP addresses.

## 5. AI and automatic dispatch

The demo uses **Groq** to analyse incidents and create daily report insights.

**What is sent:** incident details, including the description, zone and time; details of nearby incidents; team names, roles, availability and distance; festival context; text written by managers; and a summary of any earlier analysis. Daily reports use operational figures and incident details without the descriptions.

**What is not sent:** photos, the location pin, GPS coordinates and the field containing the reporter's name. If someone writes a name in a description or a manager's text, that name will reach Groq.

**Automatic dispatch:** for incidents of high or critical severity, the app sends a team automatically, without waiting for a manager's approval. Other incidents need a manager's approval.

## 6. Voice calls and dictation

**Calls** are not recorded or transcribed by the app. Sound travels directly between devices, encrypted. Supabase helps participants connect, and Google and Cloudflare servers receive network data, including IP addresses, to help establish the connection.

**Dictation** uses your browser's own speech service. Depending on the browser, your voice may be sent to its provider, such as Google or Apple. Our app receives only the text. The provider's own privacy policy applies to the sound.

## 7. Services that receive data

| Service | Purpose |
|---|---|
| **Vercel** | Hosts the site |
| **Supabase** | Stores data, provides real-time updates and connects calls |
| **Groq** | AI analysis |
| **Google and Cloudflare** | Help establish voice calls |
| **Your browser's speech provider** | Dictation, only if you use it |

We do not sell personal data, and the app contains no advertising or analytics tools. Some of these services may process data outside the European Economic Area, including in the United States.

## 8. What stays on your device

The app does not set cookies. It uses your browser's storage so that it can work offline. This may include:

- your session: name, role, department and team;
- drafts, unsent reports and unsent photos;
- a copy of open incidents, the latest 100 resolved incidents and up to 3,000 log entries, including names;
- the real GPS coordinates used to link the map to a place, if this feature was used;
- scanned bracelet links, AI conclusions, the director code, notifications and display preferences;
- app pages and files needed offline.

"End shift" (“Ieși din tură”) removes only your session. To remove everything else, delete this site's data in your browser settings. **Reports that have not been sent will be lost.**

## 9. How long data is kept

Drafts and unsent items are cleared from your device after they are sent. Other data on your device has no expiry date and stays until you delete it.

Reports, photos and log entries stored online have no automatic deletion. They remain until the team deletes them. You can ask us to delete something you submitted.

## 10. Your rights

You can ask us for access to your personal data, or to correct, delete or restrict it. You can also object to its use. Write to **festivalos.team@gmail.com** and tell us the name you used and roughly when you used the demo, so that we can find the data.

You can also complain to a data protection authority. In Romania, this is **ANSPDCP**: www.dataprotection.ro.

## 11. Changes

This policy describes the current demo. We will update it if the app changes, and before the product is used with real festivals or real personal data.
