<img src="docs/screenshots/dashboard.jpg" width="100%" alt="SmartLogix operations dashboard with job, trip, vehicle and revenue figures">

# SmartLogix

**Transport management that tries not to send trucks home empty.** SmartLogix books jobs, picks the right vehicle, looks for a return load, tracks the delivery, and works out what the trip really cost.

**[Track a shipment on the live site](https://smartlogix-oy1a.vercel.app)** · **[Mobile app](https://github.com/maliyah003/smartlogix-mobile)** · **[Prediction service](https://github.com/maliyah003/Predictive-Maintenance-Engine)**

`React 19` `Vite` `Node.js` `Express` `MongoDB` `Firebase` `Leaflet` `Recharts` `React Native` `Docker`

<br>

## A look inside

<img src="docs/screenshots/tracking.jpg" width="100%" alt="Customer tracking page with delivery progress and a live map">

<p align="center"><b>Customer tracking</b> · progress, vehicle, driver and position on the map</p>

| | |
|:--:|:--:|
| <img src="docs/screenshots/book-job.jpg" alt="Job booking form with a map"><br>**Book a job** · cargo, pickup and drop-off on a map | <img src="docs/screenshots/trips.jpg" alt="Trip list"><br>**Trips** · every job, route and assignment |
| <img src="docs/screenshots/vehicles.jpg" alt="Vehicle cards"><br>**Vehicles** · capacity, usage, licence and insurance | <img src="docs/screenshots/drivers.jpg" alt="Driver cards with scores"><br>**Drivers** · scores and incidents |
| <img src="docs/screenshots/economics.jpg" alt="Trip economics table"><br>**Economics** · price, cost and net for each trip | <img src="docs/screenshots/predictive-maintenance.jpg" alt="Predictive maintenance screen"><br>**Maintenance** · predictions for each vehicle |

<sub>Screenshots use invented demo data.</sub>

<br>

## The interesting parts

**Matching a vehicle.** Each available vehicle gets a score: 60% for how well the cargo fits and 40% for how close it is to the pickup. The best fit is 70 to 85% full. Vehicles that are booked, in maintenance, or have an expired licence or insurance are left out.

**Finding a backhaul.** The system searches around the drop-off point for pending jobs that fit the truck and end near where it started. The search radius is 20% of the trip distance, kept between 25 and 100 km. The top five are ranked on distance and how much of the truck they fill.

**Scoring drivers fairly.** Everyone starts the month at 100. Incidents take points off, but the penalty shrinks by 20% each week, one bad day can cost at most 30 points, and unverified complaints count for nothing. Delays caused by traffic or weather cost half.

**Predicting maintenance.** After every fifth trip, a vehicle's usage goes to a [machine learning service](https://github.com/maliyah003/Predictive-Maintenance-Engine) that suggests the next service it will need.

**Costing the trip.** Odometer readings, fuel, parking and tolls give the real cost and fuel efficiency. If a vehicle's fuel efficiency varies by more than 2 km/l over a week, it is flagged.

<br>

## How it fits together

```mermaid
flowchart LR
    C[Customer<br>tracking page] --> API
    A[Admin<br>web dashboard] --> API
    D[Driver<br>mobile app] --> API
    API[Express API] --> M[(MongoDB)]
    API --> F[Firebase<br>live positions]
    API --> O[OpenRouteService<br>routes]
    API --> P[Flask service<br>maintenance model]
```

| Folder | What lives there |
|:--|:--|
| `backend` | Express API, with the matching, scoring and costing logic in `services` |
| `frontend` | React dashboard and customer tracking portal |
| `driver-mobile` | Expo app for drivers |

If OpenRouteService is not configured, routes fall back to straight-line estimates. Firebase is optional too.

<br>

## Run it

You need Node.js 20 or newer and MongoDB.

```bash
git clone https://github.com/maliyah003/smartlogix.git
cd smartlogix

# API
cd backend
npm install
cp .env.example .env     # set PORT=5001, JWT_SECRET, ADMIN_USERNAME and ADMIN_PASSWORD
npm run dev

# Dashboard, in a second terminal
cd frontend
npm install
npm run dev
```

The API will not start until the login settings in `.env` are filled in. Add `ORS_API_KEY` as well for real routes. The dashboard looks for the API at `http://localhost:5001/api`. Set `VITE_API_URL` to change that.

**Who can use what**

| Who | How they sign in | What they can reach |
|:--|:--|:--|
| Customers | No login | Tracking by job ID. Changing a delivery note needs the phone number on the order |
| Drivers | A password, chosen with a one-time code from an admin | Their own trips, costs, proof of delivery and notifications |
| Admins | `ADMIN_USERNAME` and `ADMIN_PASSWORD` | Everything |

`npm test` in `backend` checks that every other route refuses visitors who are not signed in.

More detail: [API examples](backend/API_EXAMPLES.md) · [Backend quick start](backend/QUICKSTART.md)

<br>

---

Built by **[Malindu Gimhana](https://github.com/maliyah003)** · [Portfolio](https://www.malindugimhana.me) · [LinkedIn](https://www.linkedin.com/in/malindu-gimhana-700302224/)
