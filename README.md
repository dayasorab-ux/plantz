# plantz — Tree Plantation, Farm Nursery, IoT IDE, Phone/Email Packets & Plant Vision

Full-stack tree plantation & farm nursery management, real-time IoT environmental telemetry, in-app Python/Java automation IDE, picture-based plant health analyzer, phone number SMS/data packet alerts, and data visualization software.

## Key Features
- **All Modules on Sidebar**: Persistent desktop sidebar & mobile slide-out drawer with operator profiles, live WebSocket badge, and active alert counter.
- **Sites & Plant Arrangement Maps (Up to 50×50 Grid + Stored Multi-Tabs)**: Numbered dots per plant with live cursor hover inspection (species, tag, moisture, temp, health) and persistent SQLite map tabs.
- **Large Farm & Nursery Plant Moisture Matrix**: Select 1–1,000 plants, monitor moisture per plant, and water dry plants in one click.
- **Crop & House Plant Profiles + Adaptive Water Engine**: 20+ seeded profiles including 12 indoor House Plants, adjusting irrigation by temperature and moisture.
- **In-App Python 3 & Java 17 IoT IDE**: Execute live Python/Java scripts to read IoT moisture levels and trigger automated watering.
- **No-IoT Photo Health AI**: Upload or snap photos of any house plant, crop, or tree for spectral chlorophyll/stress analysis and care tips.
- **Direct Phone Messaging & Data Packet Dispatch**: Send structured SMS or JSON telemetry packets directly to any phone number (via Twilio, GSM/SMS Webhook, or native mobile SMS/WhatsApp deep links) plus automatic alert packets to subscribed numbers.

## Running Locally
```bash
npm run dev    # Backend :4000 + Vite HMR :5173
npm run build  # Build production frontend
npm start      # Start production server on http://localhost:4000
npm test       # Run full backend integration test suite
```
