# EcoWaste Citizen — Android app

Native Android client for the **Waste Management & Sustainable Development** MVP, built for
citizens: report waste issues with photos and geolocation, follow their treatment, find nearby
collection points on OpenStreetMap, read collection schedules and sorting instructions, join
awareness campaigns, and track contributions.

- **Language / UI:** Kotlin + Jetpack Compose (Material 3, emerald/green theme)
- **Architecture:** MVVM with `StateFlow` UI state collected via `collectAsStateWithLifecycle()`
- **Networking:** Retrofit + Gson + OkHttp (auth interceptor, 401 session-expiry handling)
- **Images:** Coil 2 with a custom `ImageLoader` that reuses the authenticated OkHttp client
- **Maps:** osmdroid (`org.osmdroid:osmdroid-android`, OpenStreetMap tiles) — **no Google Maps or Google Play Services**
- **Navigation:** lightweight manual back stack (`AppNavigator` + `Screen` sealed class), no `navigation-compose`
- **Dependency injection:** manual `AppContainer` created in `EcoWasteApp`
- **Session storage:** `EncryptedSharedPreferences` (with a plain-preferences fallback if the keystore is unavailable)

---

## 1. Prerequisites

| Tool | Version used |
| --- | --- |
| Android SDK | Platform **API 37**, build-tools 37.x |
| JDK | 25 (Eclipse Temurin) — Java 11 bytecode target |
| Gradle | 9.6.0 (via the included wrapper) |
| Android Gradle Plugin | 9.4.1 (built-in Kotlin support) |
| Kotlin | 2.2.10 (Compose compiler plugin only) |
| Android Studio | Narwhal or newer recommended (not required to build from CLI) |

The Android SDK location is read from `local.properties` (not committed). Create it or set
`ANDROID_HOME`:

```properties
sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk
```

## 2. Running the backend and configuring `API_BASE_URL`

Start the backend from the repository root (see `backend/` and `docs/API.md`) on port `5000`.
The backend must be reachable from the device/emulator that runs the app.

The base URL is a `buildConfigField` in `android/app/build.gradle.kts`:

```kotlin
defaultConfig {
    // Android emulator loopback to the host machine
    buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:5000/api/v1/\"")
}
```

`AppConfig.apiBaseUrl` exposes it to the app; `AppConfig.apiOrigin` strips the `/api/v1` suffix
and is used to resolve protected image URLs such as `/api/v1/files/<name>` for Coil.

**Changing it for a physical device on your LAN:** edit `API_BASE_URL` in
`android/app/build.gradle.kts` and rebuild, e.g.:

```kotlin
buildConfigField("String", "API_BASE_URL", "\"http://192.168.1.20:5000/api/v1/\"")
```

Notes:
- `http://` (cleartext) is enabled via `android:usesCleartextTraffic="true"` — fine for local
  development; use HTTPS and remove that flag for production.
- The phone and the computer must be on the same Wi-Fi network, and the host firewall must allow
  inbound TCP on port 5000.
- The emulator's `10.0.2.2` is the special alias for the host machine's loopback interface.

Demo citizen account (from `docs/API.md`): `citizen@waste.local` / `Citizen123!`.
The login screen also has a small one-tap button that fills these demo credentials.

## 3. Building

From the `android/` directory (Windows PowerShell):

```powershell
.\gradlew.bat assembleDebug --console=plain
```

Output APK:

```
android/app/build/outputs/apk/debug/app-debug.apk
```

Install on a connected device/emulator:

```powershell
adb install -r app\build\outputs\apk\debug\app-debug.apk
```

Unit tests (JVM, no device needed):

```powershell
.\gradlew.bat testDebugUnitTest --console=plain
```

Test reports: `android/app/build/reports/tests/testDebugUnitTest/index.html`.
The first build downloads dependencies from Google Maven / Maven Central (internet required).

> `local.properties` points Gradle at the local Android SDK; on another machine regenerate it
> with Android Studio or write your own `sdk.dir` path.

## 4. Permissions and manifest

| Permission | Why |
| --- | --- |
| `INTERNET`, `ACCESS_NETWORK_STATE` | API calls, image loading, map tile downloads |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | Map screen "Center on me", locating collection points around the user, pre-filling the report location |

There are **no** location permissions requested at install time: the app asks at runtime when needed
(Map screen "Center on me", Create report "Use my location") and degrades gracefully:
- Map: falls back to central Tunis (36.8065, 10.1815) with a notice when location is denied/unavailable.
- Create report: user can type latitude/longitude manually (validated ranges) if location is denied.

Other manifest entries:
- `FileProvider` (`${applicationId}.fileprovider`, `res/xml/file_paths.xml` exposes `cache/report_images/`
  and `cache/camera/`) for camera capture via `TakePicture`; gallery uses `PickVisualMedia`.
- `android:allowBackup="false"` — the encrypted token is not backed up.
- Map tiles are fetched in-app by osmdroid; osmdroid's storage permissions are not required because
  its tile cache lives in app-private storage (osmdroid 6.1.x).

## 5. Architecture overview

```
app/src/main/java/com/wasteplatform/citizen/
├── EcoWasteApp.kt            Application: osmdroid Configuration + AppContainer
├── MainActivity.kt           enableEdgeToEdge() + setContent { EcoWasteTheme { AppRoot() } }
├── di/AppContainer.kt        Manual DI: session store, OkHttp/Retrofit, repositories, Coil ImageLoader
├── data/
│   ├── remote/               Dto.kt (all API models/requests), ApiService.kt (Retrofit),
│   │                         AuthInterceptor.kt, SessionEvents.kt
│   ├── local/SessionStore.kt EncryptedSharedPreferences token + cached user JSON
│   └── repository/           Resource.kt (Loading/Success/Error), ApiExecutor.kt (error mapping),
│                             AuthRepository, ReportRepository, CatalogRepository,
│                             NotificationRepository, StatsRepository
├── ui/
│   ├── navigation/           Screen.kt (sealed destinations), AppNavigator.kt (back stack, tab switching)
│   ├── theme/                Color.kt, Type.kt, Theme.kt (emerald Material 3 light/dark)
│   ├── components/           Common.kt (EcoCard, StatusBadge, TagBadge, SelectChip, RemoteImage, states…)
│   ├── screens/              one package per feature: splash, auth, home, reports, map, schedules,
│   │                         categories, campaigns, contributions, notifications, profile
│   ├── AppRoot.kt            Back stack host, bottom navigation, auth-driven redirects, ViewModel wiring
│   └── MainActivity.kt
└── util/                     AppConfig, Validators, Formatters, PhotoUtils, LocationHelper
```

### State & data flow
- Each screen has a `ViewModel` exposing a single `StateFlow<UiState>`; composables read it with
  `collectAsStateWithLifecycle()` and call methods on the ViewModel for user actions.
- ViewModels are created via `containerViewModel(key, factory)` in `AppRoot.kt`, keyed by the
  navigation entry id, so each visit gets a fresh ViewModel while configuration changes keep it.
- Repositories return `Resource<T>` (`Loading`, `Success(data)`, `Error(message, code)`);
  `ApiExecutor` maps HTTP/IO failures to friendly messages and parses the API error envelope
  `{ success, message, errors }`.
- **Add / list refresh:** Home, My reports and Campaigns reload when they become visible
  (`LaunchedEffect(Unit) { viewModel.load() }`) so unread counts and joined flags stay current
  after returning from other screens.

### Authentication and session expiry
1. Splash calls `AuthViewModel.bootstrap()`: if a token exists it calls `GET /auth/me`; on
   success it restores the session, on `401` it clears it, on network errors it keeps the cached
   user so the app is usable offline for navigation (network screens show their error states).
2. `AuthInterceptor` adds `Authorization: Bearer <token>` to every request when a token exists.
3. If any **non-auth** request returns `401` while a token was sent, the interceptor emits
   `SessionEvents.expired`. `AuthViewModel` collects it, clears the session + token and shows an
   "info" message on the Login screen. A `LaunchedEffect` in `AppRoot` resets the back stack to
   Login whenever the user becomes `null`; the reverse redirects to Home when a user logs in.
4. Login / register persist the token and user; logout calls `POST /auth/logout` (best effort)
   and clears local state.

### Image loading
- `AppContainer.imageLoader` is a Coil `ImageLoader` whose OkHttp client shares the auth
  interceptor, so protected `/api/v1/files/<name>` images load without public URLs.
- `RemoteImage` (in `ui/components/Common.kt`) wraps `SubcomposeAsyncImage` with loading and
  placeholder states; `ImagePlaceholder` is used for missing images.

### Create report
- Category chips from `GET /categories` (active categories).
- Up to 3 photos: camera via `ActivityResultContracts.TakePicture` + `FileProvider` URI, gallery
  via `ActivityResultContracts.PickVisualMedia`. `PhotoUtils` decodes, downscales to ≤ 1600 px
  on the longest side, compresses to JPEG quality 85, and enforces a < 5 MB per-file limit.
- Description ≤ 1000 characters (counter shown; validation matches).
- Location: `LocationHelper` uses the platform `LocationManager` (no Play Services) through
  `LocationManagerCompat.getCurrentLocation` with timeout and last-known fallback; manual
  latitude/longitude fields (validated `-90..90`, `-180..180`) are always editable. Denied
  permission keeps manual entry usable and shows a notice.
- Submit is multipart: `POST /reports` with `multipart/form-data` photo parts (and `categoryId`,
  `description`, `latitude`, `longitude` fields). On success you can view the report, return
  to My reports, or start another report.

### Map & nearby points (osmdroid)
- `MapScreen` hosts `org.osmdroid.views.MapView` in an `AndroidView` using `TileSourceFactory.MAPNIK`
  (OpenStreetMap tiles), with explicit `onResume`/`onPause`/`onDetach` forwarding.
- Markers are custom `CircleMarkerDrawable` circles (blue = user, green = collection point,
  darker green = selected) so no bitmap assets are needed.
- Calls `GET /collection-points?nearLat=..&nearLng=..&radiusKm=..&limit=50`; radius chips
  5 / 10 / 25 km; "Center on me" asks for location permission at runtime, recenters the map and
  reloads points; defaults to central Tunis with an explanatory note.
- Tapping a marker or a list row selects the point, shows an info card over the map and pans
  the camera to it.

### Screen map (14 screens)
| # | Screen | Key API endpoints |
| --- | --- | --- |
| 1 | Splash | `GET /auth/me` (if token) |
| 2 | Login | `POST /auth/login` |
| 3 | Register | `POST /auth/register` |
| 4 | Home | `GET /categories`, `GET /reports`, `GET /notifications` (unread summary) |
| 5 | Create report | `GET /categories`, `POST /reports` (multipart) |
| 6 | Map & nearby collection points | `GET /collection-points` |
| 7 | My reports | `GET /reports` |
| 8 | Report details | `GET /reports/:id` |
| 9 | Collection schedules | `GET /schedules` (`upcoming`, `status=CANCELLED`, all) |
| 10 | Sorting instructions | `GET /categories` |
| 11 | Awareness campaigns (list + detail + join) | `GET /campaigns`, `GET /campaigns/:id`, `POST /campaigns/:id/join` |
| 12 | Contributions | `GET /statistics/citizen` |
| 13 | Notifications | `GET /notifications`, `PATCH /notifications/:id/read`, `POST /notifications/read-all` |
| 14 | Profile | `GET /auth/me`, `PATCH /users/me`, `POST /auth/logout` |

Design/UX details:
- Bottom navigation is shown only on the five main tabs: Home, Map, Reports, Campaigns, Profile.
- Report statuses are rendered with consistent colour badges (`statusColors`); a rejected report
  shows the rejection reason card and stops the progress timeline; the timeline steps are
  Submitted → Validated → Assigned → In progress → Resolved, and explanatory copy clarifies that
  Resolved means the field intervention was completed/confirmed.
- Contributions screen shows summary cards, a bar per `citizenStats.contributions` item scaled
  relative to the largest, and the exact disclaimer: *"These figures reflect your declared reports
  and participation. They do not represent measured quantities of recycled waste or proven
  pollution reduction."*
- Campaign detail's Join button is enabled only when today is within `[startDate, endDate]`
  (ISO dates), otherwise explanatory text is shown. Joining updates `joined` and `participantsCount`.
- Notifications: unread items are highlighted; tapping an unread item calls mark-read and updates
  the count; "Mark all read" marks everything read.

## 6. Dependency versions

See `gradle/libs.versions.toml`. Summary:

| Component | Version |
| --- | --- |
| Android Gradle Plugin | 9.4.1 |
| Kotlin (Compose plugin) | 2.2.10 |
| Gradle | 9.6.0 |
| compileSdk / targetSdk / minSdk | 37 / 37 / 26 |
| Compose BOM | 2026.02.01 (Material 3, Material Icons Extended, foundation pager) |
| AndroidX Core KTX | 1.15.0 |
| Activity Compose | 1.10.1 |
| Lifecycle (runtime-ktx, runtime-compose, viewmodel-compose) | 2.8.7 |
| Retrofit + converter-gson | 2.11.0 |
| OkHttp + logging-interceptor | 4.12.0 |
| Gson | 2.11.0 |
| Coil Compose | 2.7.0 |
| osmdroid-android | 6.1.20 |
| androidx.security:security-crypto | 1.1.0-alpha06 |
| kotlinx-coroutines-android | 1.9.0 |
| JUnit (unit tests) | 4.13.2 |

## 7. Unit tests

`app/src/test/java/com/wasteplatform/citizen/ValidationTest.kt` contains pure-JVM tests:
- `ValidatorsTest` (6 tests): email, password, optional phone, names, latitude/longitude ranges,
  description length.
- `FormattersTest` (8 tests): status labels, point type labels, text snippets, coordinate label,
  calendar date formatting/fallback, campaign date-window check, report status filter groups.

Run with `.\gradlew.bat testDebugUnitTest --console=plain`. These tests do not touch Android
framework classes or the network. There are no instrumented UI tests in this project.

## 8. Manual QA checklist

1. Launch with the backend running: Splash → Login (if no valid session) or Home (if token valid).
2. Log in with `citizen@waste.local` / `Citizen123!`, or register a new citizen and confirm you
   land on Home.
3. Home quick actions navigate to every feature; bottom bar switches between the 5 main tabs.
4. Create report: pick a category, add camera and gallery photos, use location or type
   coordinates, submit; then open it from My reports.
5. Map: grant location → map centers on you and lists points within the radius; toggle radius;
   tap markers/list rows; deny location → Tunis fallback message.
6. Schedules: Upcoming / All / Cancelled tabs render; cancelled schedules are clearly flagged.
7. Sorting guide: expandable categories with search.
8. Campaigns: open detail, join an active campaign, verify Joined badge and participant count.
9. Contributions: summary, bars, and the exact disclaimer text.
10. Notifications: unread highlight, tap to mark read, "Mark all read".
11. Profile: edit name/phone and save; log out (confirmation dialog).
12. Session expiry: delete/invalidate the token server-side and trigger a request → app returns
    to Login with a session-expired message.

## 9. Caveats and known limitations

- **MVP scope:** no offline caching/database; screens load from the network on each visit and show
  loading/error/empty states. Only the session (token + user) is cached locally.
- **API base URL** is a build-time constant; change `API_BASE_URL` in `app/build.gradle.kts` and
  rebuild to point at a different host. Cleartext HTTP is allowed for local development only.
- **osmdroid tiles** come from OpenStreetMap's public tile servers (via `MAPNIK`), which are
  subject to OSM's tile usage policy; a production app should set a custom User-Agent/tile source
  or a paid provider. Map tiles require internet.
- **Location** uses only the platform `LocationManager` (no fused provider). Indoor fixes can be
  slow or unavailable; the map falls back to central Tunis and the report form always accepts
  manual coordinates.
- The report detail timeline is derived from the `status` field (plus a note when an intervention
  is `COMPLETED` while the report is still `IN_PROGRESS`); the API does not expose a per-step
  history array.
- Profile editing lets citizens change first name, last name and phone; email and role are
  read-only, and password change is not implemented.
- `security-crypto 1.1.0-alpha06` is the latest published AndroidX release; `SessionStore` falls
  back to plain private `SharedPreferences` if encrypted storage cannot be initialised on a
  device.
- A couple of resources (`res/xml/backup_rules.xml`, `res/xml/data_extraction_rules.xml`) are
  unused leftovers from the project template and harmless.
- The APK is a debug build (~21 MB) with debug signing; release minification/signing is not
  configured.
- Compose BOM 2026.02.01 APIs are used as resolved; a few Material 3 / foundation APIs are
  experimental and annotated with `@OptIn`.
