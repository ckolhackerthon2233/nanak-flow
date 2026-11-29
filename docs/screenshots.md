# Portal screenshots

One screenshot per portal, taken from a local run with the synthetic seed data (Sunrise City Hospital). No real patient data appears in them. The QR codes shown were 30-second, single-use tokens that expired right after capture.

The files live in `apps/web/public/screenshots/`, so a running web app also serves them at `/screenshots/<name>.png`. The service worker does not cache them.

| Portal            | Screenshot                                                                      |
| ----------------- | ------------------------------------------------------------------------------- |
| Administration    | ![Administration portal](../apps/web/public/screenshots/admin.png)              |
| Reception         | ![Reception portal](../apps/web/public/screenshots/reception.png)               |
| Doctor            | ![Doctor portal](../apps/web/public/screenshots/doctor.png)                     |
| Nursing           | ![Nursing portal](../apps/web/public/screenshots/nursing.png)                   |
| Laboratory        | ![Laboratory portal](../apps/web/public/screenshots/laboratory.png)             |
| Pharmacy          | ![Pharmacy portal](../apps/web/public/screenshots/pharmacy.png)                 |
| Billing           | ![Billing portal](../apps/web/public/screenshots/billing.png)                   |
| Patient           | ![Patient portal](../apps/web/public/screenshots/patient.png)                   |
| Patient on mobile | ![Patient portal on a phone](../apps/web/public/screenshots/patient-mobile.png) |

Do not add a screenshot of the login page: in local development it shows the demo accounts panel.
