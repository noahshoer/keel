# Rust API

The domain rules, storage and app service are documented with rustdoc:

- [`keel_core`](api/keel_core/index.html): tasks, dates, repeats, quick add, filters, views, streaks. Pure, with no I/O.
- [`keel_storage`](api/keel_storage/index.html): the SQLite repository.
- [`keel_service`](api/keel_service/index.html): `AppService`, the layer the app's commands call.
