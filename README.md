# Smart Home Energy Monitor ⚡

Real-time home energy monitoring system with room-by-room power breakdown, cost tracking, and consumption analytics.

![Python](https://img.shields.io/badge/Backend-Python%203.8+-blue)
![Flask](https://img.shields.io/badge/Framework-Flask-green)
![License](https://img.shields.io/badge/License-MIT-yellow)

## Features

### Real-Time Monitoring
- **Live Power Tracking**: Current wattage and amperage for entire home
- **Room-by-Room Breakdown**: Individual monitoring for each room
- **Appliance-Level Detail**: See which devices consume the most power
- **Voltage Monitoring**: Track grid voltage in real-time

### Cost Management
- **Dynamic Billing**: Automatic cost calculation based on usage
- **Peak Hour Rates**: Different rates for peak/off-peak hours
- **Monthly Projections**: Estimated monthly bill based on current usage
- **Currency Support**: PKR, USD, EUR, GBP

### Analytics
- **Hourly Power Profile**: 24-hour usage pattern visualization
- **Weekly Comparison**: Day-by-day energy consumption
- **Monthly Trends**: Long-term usage tracking
- **Top Consumers**: Identify highest energy-using appliances

### Smart Alerts
- **High Power Warnings**: Alert when consumption exceeds threshold
- **Unusual Usage Detection**: Notify abnormal consumption patterns
- **Peak Hour Reminders**: Notification during expensive rate periods
- **Energy Saving Tips**: Personalized recommendations

### Simulation Mode
- **No Hardware Required**: Full demo without CT clamps or sensors
- **Realistic Data**: Time-based usage patterns per room/appliance
- **Perfect for Testing**: Develop and test without physical setup

## Screenshots

### Dashboard
- Real-time power, energy, and cost cards
- Live power consumption graph
- Room distribution pie chart
- Top energy consumers list

### Room Details
- Per-room power consumption
- Appliance-level breakdown
- Active/standby status indicators

### Analytics
- Hourly bar chart with peak hour highlighting
- Weekly energy usage comparison
- Monthly trend line chart
- Energy saving tips

### Billing
- Current billing period overview
- Usage vs estimated totals
- Rate information (standard/peak)
- Daily cost breakdown

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                Smart Home Energy Monitor                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────┐         ┌──────────────────────────┐ │
│  │   Flask Backend  │◄───────►│    Web Dashboard         │ │
│  │   (Python)       │         │    (HTML/CSS/JS)         │ │
│  └──────────────────┘         └──────────────────────────┘ │
│           │                              │                  │
│           ▼                              ▼                  │
│  ┌──────────────────┐         ┌──────────────────────────┐ │
│  │ • REST API       │         │ • Chart.js Graphs        │ │
│  │ • WebSocket      │         │ • Real-time Updates      │ │
│  │ • CT Clamp Sim   │         │ • Responsive Design      │ │
│  │ • Cost Calc      │         │ • Dark/Light Theme       │ │
│  │ • Alerts Engine  │         │ • Multi-page Navigation  │ │
│  └──────────────────┘         └──────────────────────────┘ │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## Room Configuration

| Room | Appliances | Typical Load |
|------|------------|--------------|
| Living Room | TV, AC, Fan, Lights, Router | 400-1800W |
| Kitchen | Refrigerator, Microwave, Kettle, Exhaust | 200-3500W |
| Master Bedroom | AC, Fan, TV, Chargers, Lights | 150-1400W |
| Kids Bedroom | Fan, Computer, Study Lamp, Lights | 50-300W |
| Bathroom | Water Heater, Exhaust, Lights | 50-2050W |
| Garage | Lights, Power Tools, Camera | 50-1550W |
| Outdoor | Porch Lights, Security, Water Pump | 30-850W |

## Installation

### 1. Clone Repository
```bash
git clone https://github.com/harrissohail6/Smart-Home-Energy-Monitor.git
cd Smart-Home-Energy-Monitor
```

### 2. Install Backend Dependencies
```bash
cd backend
pip install -r requirements.txt
```

### 3. Run Backend Server
```bash
python app.py
```

Server starts at `http://localhost:5000`

### 4. Open Dashboard
Open `dashboard/index.html` in a web browser, or access via Flask at `http://localhost:5000`

## API Reference

### Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/readings` | Get all room readings |
| GET | `/api/readings/<room_id>` | Get specific room readings |
| GET | `/api/billing` | Get billing information |
| GET | `/api/analytics/hourly` | Get 24-hour breakdown |
| GET | `/api/analytics/weekly` | Get weekly data |
| GET | `/api/analytics/monthly` | Get monthly trends |
| GET | `/api/analytics/rooms` | Get room comparison |
| GET | `/api/analytics/consumers` | Get top consumers |
| GET | `/api/alerts` | Get system alerts |
| GET | `/api/tips` | Get energy saving tips |
| GET/POST | `/api/config` | Get/update configuration |
| GET | `/api/rooms` | List all rooms |

### Example Response: `/api/readings`
```json
{
  "rooms": {
    "living_room": {
      "room_id": "living_room",
      "room_name": "Living Room",
      "icon": "🛋️",
      "total_power_watts": 523.45,
      "total_current_amps": 2.38,
      "appliances": [
        {
          "name": "LED TV",
          "power_watts": 120.5,
          "current_amps": 0.548,
          "is_active": true
        }
      ]
    }
  },
  "total_power_watts": 2145.67,
  "total_current_amps": 9.75,
  "voltage": 220,
  "timestamp": "2024-12-05T18:30:00Z"
}
```

## Configuration

### Backend Settings
Edit `CONFIG` in `backend/app.py`:

```python
CONFIG = {
    'voltage': 220,              # Grid voltage
    'currency': 'PKR',           # Currency code
    'rate_per_kwh': 25.0,        # Standard rate
    'peak_rate_multiplier': 1.5, # Peak hour multiplier
    'peak_hours': [(18, 22)],    # 6 PM to 10 PM
    'billing_day': 1,            # Billing cycle start
    'alert_threshold_watts': 5000,
    'simulation_mode': True
}
```

### Dashboard Settings
Configure via Settings page:
- Electricity rates
- Alert thresholds
- Theme (dark/light)
- Update interval

## Hardware Integration (Optional)

For real hardware monitoring, you'll need:

### Components
| Component | Purpose | Quantity |
|-----------|---------|----------|
| ESP32/Arduino | Microcontroller | 1 |
| SCT-013 CT Clamp | Current sensing | 1-8 |
| ZMPT101B | Voltage sensing | 1 |
| Burden Resistor | CT output scaling | 1-8 |
| Power Supply | 5V for MCU | 1 |

### Wiring
```
CT Clamp → Burden Resistor → ADC Pin
ZMPT101B → ADC Pin
ESP32 → WiFi → Flask Backend
```

## Usage Patterns

The simulation uses time-based patterns for realistic data:

| Pattern | Active Hours | Description |
|---------|--------------|-------------|
| always | 24/7 | Refrigerator, Router |
| morning | 6AM-10AM | Water heater, Kettle |
| daytime | 8AM-6PM | Fans during work |
| evening | 5PM-11PM | TV, Lights |
| night | 10PM-7AM | AC, Bedroom fans |
| meals | 7-8AM, 12-1PM, 7-8PM | Microwave, Exhaust |
| peak_hours | 6PM-10PM | High AC usage |
| weekend | Sat-Sun | Power tools |

## Cost Calculation

```
Standard Cost = kWh × Rate (25 PKR/kWh)
Peak Cost = kWh × Rate × 1.5 (37.5 PKR/kWh)

Peak Hours: 6 PM - 10 PM
```

### Sample Bill Estimation
| Usage | Rate | Cost |
|-------|------|------|
| 500 kWh (standard) | 25 PKR | 12,500 PKR |
| 100 kWh (peak) | 37.5 PKR | 3,750 PKR |
| **Total** | | **16,250 PKR** |

## Project Structure

```
Smart-Home-Energy-Monitor/
├── backend/
│   ├── app.py              # Flask API server
│   └── requirements.txt    # Python dependencies
├── dashboard/
│   ├── index.html          # Main dashboard
│   ├── css/
│   │   └── dashboard.css   # Styles
│   └── js/
│       └── dashboard.js    # Frontend logic
├── data/                   # Data storage
├── docs/                   # Documentation
├── README.md
└── LICENSE
```

## Technologies Used

### Backend
- Python 3.8+
- Flask (Web framework)
- Flask-SocketIO (Real-time updates)
- Flask-CORS (Cross-origin support)

### Frontend
- HTML5 / CSS3
- JavaScript (ES6+)
- Chart.js (Data visualization)
- Socket.IO Client (WebSocket)

## Future Enhancements

- [ ] ESP32 firmware for real CT clamp integration
- [ ] MQTT protocol support
- [ ] Mobile app (React Native)
- [ ] Solar panel production monitoring
- [ ] Smart plug integration (Tuya, TP-Link)
- [ ] Machine learning for usage prediction
- [ ] Export reports (PDF, CSV)
- [ ] Multi-home support

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/new-feature`)
3. Commit changes (`git commit -m 'Add new feature'`)
4. Push to branch (`git push origin feature/new-feature`)
5. Open Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Author

**Haris Sohail**
- Portfolio: [harrissohail6.github.io](https://harrissohail6.github.io)
- GitHub: [@harrissohail6](https://github.com/harrissohail6)

## Acknowledgments

- Chart.js for beautiful visualizations
- Socket.IO for real-time communication
- Flask community for excellent documentation

---

⭐ Star this repo if you find it useful!
