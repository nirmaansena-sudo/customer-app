# Nirmaan Sena | Client

Client accounts, home, shop, guest catalogue, checkout, bookings, projects, estimator and Buddy.

Routes: `/ · /shop · /catalogue`


## Integrated build
Clone customer-app, design-partner-app, employee-app, vendor-app and the private admin-dashboard from nirmaansena-sudo into sibling folders. The apps share a single origin, server, identity and D1 database. Node 24 is required. From the parent directory run

```sh
node admin-dashboard/assemble.mjs
cd nirmaan-build
npm run install:ci
npm run build
```

See admin-dashboard/src/README.md for runtime bindings and admin-dashboard/database/README.md for catalogue setup. Configure identity, storage, secrets and the launcher origin for your environment. Git changes do not deploy the live apps.
