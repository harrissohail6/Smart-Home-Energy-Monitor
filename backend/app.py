"""
Smart Home Energy Monitor - Backend API
Real-time energy monitoring with room-by-room breakdown
"""

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_socketio import SocketIO, emit
from datetime import datetime, timedelta
import random
import math
import json
import os
import threading
import time

app = Flask(__name__)
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*")

# ============================================================
# Configuration
# ============================================================

CONFIG = {
    'voltage': 220,  # Standard voltage (V)
    'currency': 'PKR',
    'rate_per_kwh': 25.0,  # Electricity rate per kWh
    'peak_rate_multiplier': 1.5,  # Peak hours multiplier
    'peak_hours': [(18, 22)],  # 6 PM to 10 PM
    'billing_day': 1,  # Day of month for billing cycle
    'alert_threshold_watts': 5000,  # Alert if total exceeds this
    'simulation_mode': True
}

# ============================================================
# Room & Appliance Definitions
# ============================================================

ROOMS = {
    'living_room': {
        'name': 'Living Room',
        'icon': '🛋️',
        'appliances': [
            {'name': 'LED TV', 'base_watts': 120, 'standby_watts': 5, 'usage_pattern': 'evening'},
            {'name': 'Air Conditioner', 'base_watts': 1500, 'standby_watts': 10, 'usage_pattern': 'peak_hours'},
            {'name': 'Ceiling Fan', 'base_watts': 75, 'standby_watts': 0, 'usage_pattern': 'daytime'},
            {'name': 'LED Lights', 'base_watts': 40, 'standby_watts': 0, 'usage_pattern': 'evening'},
            {'name': 'WiFi Router', 'base_watts': 12, 'standby_watts': 12, 'usage_pattern': 'always'}
        ]
    },
    'kitchen': {
        'name': 'Kitchen',
        'icon': '🍳',
        'appliances': [
            {'name': 'Refrigerator', 'base_watts': 150, 'standby_watts': 80, 'usage_pattern': 'always'},
            {'name': 'Microwave', 'base_watts': 1200, 'standby_watts': 3, 'usage_pattern': 'meals'},
            {'name': 'Electric Kettle', 'base_watts': 2000, 'standby_watts': 0, 'usage_pattern': 'morning'},
            {'name': 'Exhaust Fan', 'base_watts': 45, 'standby_watts': 0, 'usage_pattern': 'meals'},
            {'name': 'LED Lights', 'base_watts': 30, 'standby_watts': 0, 'usage_pattern': 'evening'}
        ]
    },
    'bedroom_master': {
        'name': 'Master Bedroom',
        'icon': '🛏️',
        'appliances': [
            {'name': 'Air Conditioner', 'base_watts': 1200, 'standby_watts': 10, 'usage_pattern': 'night'},
            {'name': 'Ceiling Fan', 'base_watts': 70, 'standby_watts': 0, 'usage_pattern': 'night'},
            {'name': 'LED TV', 'base_watts': 80, 'standby_watts': 3, 'usage_pattern': 'night'},
            {'name': 'Phone Chargers', 'base_watts': 25, 'standby_watts': 2, 'usage_pattern': 'night'},
            {'name': 'LED Lights', 'base_watts': 25, 'standby_watts': 0, 'usage_pattern': 'evening'}
        ]
    },
    'bedroom_kids': {
        'name': 'Kids Bedroom',
        'icon': '🧒',
        'appliances': [
            {'name': 'Ceiling Fan', 'base_watts': 70, 'standby_watts': 0, 'usage_pattern': 'night'},
            {'name': 'Study Lamp', 'base_watts': 15, 'standby_watts': 0, 'usage_pattern': 'evening'},
            {'name': 'Computer', 'base_watts': 200, 'standby_watts': 5, 'usage_pattern': 'evening'},
            {'name': 'LED Lights', 'base_watts': 20, 'standby_watts': 0, 'usage_pattern': 'evening'}
        ]
    },
    'bathroom': {
        'name': 'Bathroom',
        'icon': '🚿',
        'appliances': [
            {'name': 'Water Heater', 'base_watts': 2000, 'standby_watts': 50, 'usage_pattern': 'morning'},
            {'name': 'Exhaust Fan', 'base_watts': 30, 'standby_watts': 0, 'usage_pattern': 'morning'},
            {'name': 'LED Lights', 'base_watts': 15, 'standby_watts': 0, 'usage_pattern': 'morning'}
        ]
    },
    'garage': {
        'name': 'Garage',
        'icon': '🚗',
        'appliances': [
            {'name': 'LED Lights', 'base_watts': 40, 'standby_watts': 0, 'usage_pattern': 'evening'},
            {'name': 'Power Tools', 'base_watts': 1500, 'standby_watts': 0, 'usage_pattern': 'weekend'},
            {'name': 'Security Camera', 'base_watts': 8, 'standby_watts': 8, 'usage_pattern': 'always'}
        ]
    },
    'outdoor': {
        'name': 'Outdoor',
        'icon': '🌳',
        'appliances': [
            {'name': 'Porch Lights', 'base_watts': 30, 'standby_watts': 0, 'usage_pattern': 'night'},
            {'name': 'Security Lights', 'base_watts': 50, 'standby_watts': 0, 'usage_pattern': 'night'},
            {'name': 'Water Pump', 'base_watts': 750, 'standby_watts': 0, 'usage_pattern': 'morning'}
        ]
    }
}

# ============================================================
# Data Storage
# ============================================================

class EnergyDataStore:
    def __init__(self):
        self.current_readings = {}
        self.hourly_history = []  # Last 24 hours
        self.daily_history = []   # Last 30 days
        self.alerts = []
        self.last_update = None

    def add_reading(self, room_id, data):
        self.current_readings[room_id] = {
            **data,
            'timestamp': datetime.now().isoformat()
        }
        self.last_update = datetime.now()

    def add_hourly_snapshot(self, data):
        self.hourly_history.append({
            'timestamp': datetime.now().isoformat(),
            'data': data
        })
        # Keep only last 24 hours
        if len(self.hourly_history) > 24:
            self.hourly_history.pop(0)

    def add_daily_snapshot(self, data):
        self.daily_history.append({
            'date': datetime.now().strftime('%Y-%m-%d'),
            'data': data
        })
        # Keep only last 30 days
        if len(self.daily_history) > 30:
            self.daily_history.pop(0)

    def add_alert(self, alert):
        self.alerts.append({
            **alert,
            'timestamp': datetime.now().isoformat(),
            'read': False
        })
        # Keep only last 50 alerts
        if len(self.alerts) > 50:
            self.alerts.pop(0)

data_store = EnergyDataStore()

# ============================================================
# CT Clamp Simulation
# ============================================================

def get_usage_factor(pattern, hour):
    """Get usage factor based on pattern and current hour"""
    factors = {
        'always': 1.0,
        'morning': 1.0 if 6 <= hour < 10 else 0.1,
        'daytime': 1.0 if 8 <= hour < 18 else 0.2,
        'evening': 1.0 if 17 <= hour < 23 else 0.1,
        'night': 1.0 if hour >= 22 or hour < 7 else 0.1,
        'meals': 1.0 if hour in [7, 8, 12, 13, 19, 20] else 0.1,
        'peak_hours': 1.0 if 18 <= hour < 22 else 0.3,
        'weekend': 1.0 if datetime.now().weekday() >= 5 else 0.1
    }
    return factors.get(pattern, 0.5)

def simulate_ct_clamp_reading(appliance, hour):
    """Simulate CT clamp current reading for an appliance"""
    base_watts = appliance['base_watts']
    standby_watts = appliance['standby_watts']
    pattern = appliance['usage_pattern']

    # Get usage factor
    usage_factor = get_usage_factor(pattern, hour)

    # Add some randomness
    noise = random.uniform(0.85, 1.15)

    # Calculate power
    if usage_factor > 0.5:
        # Appliance is ON
        power = base_watts * usage_factor * noise
    else:
        # Appliance is in standby or OFF
        power = standby_watts * noise if standby_watts > 0 else 0

    # Calculate current (I = P / V)
    current = power / CONFIG['voltage']

    return {
        'power_watts': round(power, 2),
        'current_amps': round(current, 3),
        'is_active': usage_factor > 0.5
    }

def get_room_reading(room_id):
    """Get simulated readings for all appliances in a room"""
    if room_id not in ROOMS:
        return None

    room = ROOMS[room_id]
    hour = datetime.now().hour

    appliances_data = []
    total_power = 0
    total_current = 0

    for appliance in room['appliances']:
        reading = simulate_ct_clamp_reading(appliance, hour)
        appliances_data.append({
            'name': appliance['name'],
            **reading
        })
        total_power += reading['power_watts']
        total_current += reading['current_amps']

    return {
        'room_id': room_id,
        'room_name': room['name'],
        'icon': room['icon'],
        'total_power_watts': round(total_power, 2),
        'total_current_amps': round(total_current, 3),
        'appliances': appliances_data,
        'timestamp': datetime.now().isoformat()
    }

def get_all_readings():
    """Get readings for all rooms"""
    readings = {}
    total_power = 0
    total_current = 0

    for room_id in ROOMS:
        reading = get_room_reading(room_id)
        readings[room_id] = reading
        total_power += reading['total_power_watts']
        total_current += reading['total_current_amps']
        data_store.add_reading(room_id, reading)

    return {
        'rooms': readings,
        'total_power_watts': round(total_power, 2),
        'total_current_amps': round(total_current, 3),
        'voltage': CONFIG['voltage'],
        'timestamp': datetime.now().isoformat()
    }

# ============================================================
# Cost Calculation
# ============================================================

def is_peak_hour(hour=None):
    """Check if current hour is peak hour"""
    if hour is None:
        hour = datetime.now().hour
    for start, end in CONFIG['peak_hours']:
        if start <= hour < end:
            return True
    return False

def calculate_cost(kwh, include_peak=True):
    """Calculate electricity cost"""
    rate = CONFIG['rate_per_kwh']
    if include_peak and is_peak_hour():
        rate *= CONFIG['peak_rate_multiplier']
    return round(kwh * rate, 2)

def get_billing_info():
    """Get current billing cycle information"""
    now = datetime.now()
    billing_day = CONFIG['billing_day']

    # Calculate billing period
    if now.day >= billing_day:
        period_start = now.replace(day=billing_day, hour=0, minute=0, second=0)
        next_month = now.month + 1 if now.month < 12 else 1
        next_year = now.year if now.month < 12 else now.year + 1
        period_end = now.replace(year=next_year, month=next_month, day=billing_day)
    else:
        prev_month = now.month - 1 if now.month > 1 else 12
        prev_year = now.year if now.month > 1 else now.year - 1
        period_start = now.replace(year=prev_year, month=prev_month, day=billing_day)
        period_end = now.replace(day=billing_day)

    days_elapsed = (now - period_start).days
    days_remaining = (period_end - now).days

    # Estimate monthly usage (based on current rate)
    current_reading = get_all_readings()
    hourly_kwh = current_reading['total_power_watts'] / 1000
    daily_kwh = hourly_kwh * 24

    estimated_usage = daily_kwh * (days_elapsed + days_remaining)
    current_usage = daily_kwh * days_elapsed

    return {
        'period_start': period_start.strftime('%Y-%m-%d'),
        'period_end': period_end.strftime('%Y-%m-%d'),
        'days_elapsed': days_elapsed,
        'days_remaining': days_remaining,
        'current_usage_kwh': round(current_usage, 2),
        'estimated_usage_kwh': round(estimated_usage, 2),
        'current_cost': calculate_cost(current_usage, False),
        'estimated_cost': calculate_cost(estimated_usage, False),
        'rate_per_kwh': CONFIG['rate_per_kwh'],
        'currency': CONFIG['currency'],
        'is_peak_hour': is_peak_hour()
    }

# ============================================================
# Analytics
# ============================================================

def get_hourly_breakdown():
    """Get power usage breakdown by hour"""
    hourly_data = []
    for hour in range(24):
        total_power = 0
        for room_id, room in ROOMS.items():
            for appliance in room['appliances']:
                reading = simulate_ct_clamp_reading(appliance, hour)
                total_power += reading['power_watts']
        hourly_data.append({
            'hour': hour,
            'label': f"{hour:02d}:00",
            'power_watts': round(total_power, 2),
            'is_peak': is_peak_hour(hour)
        })
    return hourly_data

def get_room_comparison():
    """Get power comparison across rooms"""
    readings = get_all_readings()
    room_data = []

    for room_id, room in readings['rooms'].items():
        percentage = (room['total_power_watts'] / readings['total_power_watts'] * 100) if readings['total_power_watts'] > 0 else 0
        room_data.append({
            'room_id': room_id,
            'room_name': room['room_name'],
            'icon': room['icon'],
            'power_watts': room['total_power_watts'],
            'percentage': round(percentage, 1)
        })

    # Sort by power usage
    room_data.sort(key=lambda x: x['power_watts'], reverse=True)
    return room_data

def get_top_consumers():
    """Get top energy consuming appliances"""
    consumers = []
    readings = get_all_readings()

    for room_id, room in readings['rooms'].items():
        for appliance in room['appliances']:
            if appliance['power_watts'] > 0:
                consumers.append({
                    'room': room['room_name'],
                    'appliance': appliance['name'],
                    'power_watts': appliance['power_watts'],
                    'is_active': appliance['is_active']
                })

    # Sort by power and get top 10
    consumers.sort(key=lambda x: x['power_watts'], reverse=True)
    return consumers[:10]

def generate_weekly_data():
    """Generate simulated weekly data"""
    weekly = []
    for i in range(7):
        date = datetime.now() - timedelta(days=6-i)
        # Simulate daily usage with some variation
        base_kwh = random.uniform(15, 25)
        weekend_factor = 1.3 if date.weekday() >= 5 else 1.0
        daily_kwh = base_kwh * weekend_factor

        weekly.append({
            'date': date.strftime('%Y-%m-%d'),
            'day': date.strftime('%a'),
            'kwh': round(daily_kwh, 2),
            'cost': calculate_cost(daily_kwh, False)
        })
    return weekly

def generate_monthly_data():
    """Generate simulated monthly data"""
    monthly = []
    now = datetime.now()

    for i in range(12):
        month_date = now - timedelta(days=30 * (11-i))
        # Simulate monthly usage with seasonal variation
        base_kwh = random.uniform(400, 600)

        # Higher usage in summer (AC) and winter (heating)
        month = month_date.month
        if month in [6, 7, 8]:  # Summer
            seasonal_factor = 1.4
        elif month in [12, 1, 2]:  # Winter
            seasonal_factor = 1.2
        else:
            seasonal_factor = 1.0

        monthly_kwh = base_kwh * seasonal_factor

        monthly.append({
            'month': month_date.strftime('%b'),
            'year': month_date.year,
            'kwh': round(monthly_kwh, 2),
            'cost': calculate_cost(monthly_kwh, False)
        })
    return monthly

# ============================================================
# Alerts System
# ============================================================

def check_alerts(readings):
    """Check for alert conditions"""
    alerts = []
    total_power = readings['total_power_watts']

    # High power consumption alert
    if total_power > CONFIG['alert_threshold_watts']:
        alerts.append({
            'type': 'high_power',
            'severity': 'warning',
            'title': 'High Power Consumption',
            'message': f"Total power consumption ({total_power:.0f}W) exceeds threshold ({CONFIG['alert_threshold_watts']}W)",
            'value': total_power
        })

    # Check for unusual appliance usage
    hour = datetime.now().hour
    for room_id, room in readings['rooms'].items():
        for appliance in room['appliances']:
            # Night-time high power usage (except night appliances)
            if 0 <= hour < 6 and appliance['power_watts'] > 500:
                appliance_name = appliance['name']
                if 'Air Conditioner' not in appliance_name and 'Refrigerator' not in appliance_name:
                    alerts.append({
                        'type': 'unusual_usage',
                        'severity': 'info',
                        'title': 'Unusual Night Usage',
                        'message': f"{appliance_name} in {room['room_name']} is consuming {appliance['power_watts']:.0f}W at night",
                        'value': appliance['power_watts']
                    })

    # Peak hour notification
    if is_peak_hour():
        alerts.append({
            'type': 'peak_hour',
            'severity': 'info',
            'title': 'Peak Hours Active',
            'message': f"Currently in peak hours. Rate is {CONFIG['rate_per_kwh'] * CONFIG['peak_rate_multiplier']} {CONFIG['currency']}/kWh",
            'value': None
        })

    # Add to data store
    for alert in alerts:
        data_store.add_alert(alert)

    return alerts

def get_energy_tips():
    """Get energy saving tips based on current usage"""
    readings = get_all_readings()
    tips = []

    # Check for standby power waste
    standby_total = 0
    for room_id, room in readings['rooms'].items():
        for appliance in room['appliances']:
            if not appliance['is_active'] and appliance['power_watts'] > 0:
                standby_total += appliance['power_watts']

    if standby_total > 50:
        tips.append({
            'category': 'standby',
            'title': 'Reduce Standby Power',
            'description': f"You're using {standby_total:.0f}W on standby devices. Consider using power strips to fully disconnect devices.",
            'potential_savings': f"{standby_total * 24 * 30 / 1000:.1f} kWh/month"
        })

    # Peak hour tips
    if is_peak_hour():
        tips.append({
            'category': 'timing',
            'title': 'Shift High-Power Tasks',
            'description': "Consider running washing machines, dishwashers, and other high-power appliances during off-peak hours.",
            'potential_savings': f"{CONFIG['rate_per_kwh'] * (CONFIG['peak_rate_multiplier'] - 1):.1f} {CONFIG['currency']}/kWh saved"
        })

    # AC optimization
    for room_id, room in readings['rooms'].items():
        for appliance in room['appliances']:
            if 'Air Conditioner' in appliance['name'] and appliance['is_active']:
                tips.append({
                    'category': 'cooling',
                    'title': 'Optimize AC Usage',
                    'description': f"Set AC to 24-26°C instead of lower temperatures. Each degree saves 3-5% energy.",
                    'potential_savings': "10-15% on cooling costs"
                })
                break

    return tips

# ============================================================
# API Routes
# ============================================================

@app.route('/')
def index():
    """API welcome message"""
    return jsonify({
        'name': 'Smart Home Energy Monitor API',
        'version': '1.0.0',
        'endpoints': {
            '/api/readings': 'Get current power readings',
            '/api/readings/<room_id>': 'Get readings for specific room',
            '/api/billing': 'Get billing information',
            '/api/analytics/hourly': 'Get hourly breakdown',
            '/api/analytics/rooms': 'Get room comparison',
            '/api/analytics/consumers': 'Get top consumers',
            '/api/analytics/weekly': 'Get weekly data',
            '/api/analytics/monthly': 'Get monthly data',
            '/api/alerts': 'Get alerts',
            '/api/tips': 'Get energy saving tips',
            '/api/config': 'Get/update configuration'
        }
    })

@app.route('/api/readings')
def api_readings():
    """Get current power readings for all rooms"""
    readings = get_all_readings()
    alerts = check_alerts(readings)
    return jsonify({
        **readings,
        'alerts': alerts
    })

@app.route('/api/readings/<room_id>')
def api_room_readings(room_id):
    """Get readings for a specific room"""
    reading = get_room_reading(room_id)
    if reading:
        return jsonify(reading)
    return jsonify({'error': 'Room not found'}), 404

@app.route('/api/billing')
def api_billing():
    """Get billing information"""
    return jsonify(get_billing_info())

@app.route('/api/analytics/hourly')
def api_hourly():
    """Get hourly power breakdown"""
    return jsonify(get_hourly_breakdown())

@app.route('/api/analytics/rooms')
def api_rooms():
    """Get room power comparison"""
    return jsonify(get_room_comparison())

@app.route('/api/analytics/consumers')
def api_consumers():
    """Get top energy consumers"""
    return jsonify(get_top_consumers())

@app.route('/api/analytics/weekly')
def api_weekly():
    """Get weekly energy data"""
    return jsonify(generate_weekly_data())

@app.route('/api/analytics/monthly')
def api_monthly():
    """Get monthly energy data"""
    return jsonify(generate_monthly_data())

@app.route('/api/alerts')
def api_alerts():
    """Get all alerts"""
    return jsonify(data_store.alerts)

@app.route('/api/alerts/mark-read', methods=['POST'])
def api_mark_alerts_read():
    """Mark alerts as read"""
    for alert in data_store.alerts:
        alert['read'] = True
    return jsonify({'status': 'success'})

@app.route('/api/tips')
def api_tips():
    """Get energy saving tips"""
    return jsonify(get_energy_tips())

@app.route('/api/config', methods=['GET', 'POST'])
def api_config():
    """Get or update configuration"""
    if request.method == 'POST':
        data = request.get_json()
        if 'rate_per_kwh' in data:
            CONFIG['rate_per_kwh'] = float(data['rate_per_kwh'])
        if 'currency' in data:
            CONFIG['currency'] = data['currency']
        if 'alert_threshold_watts' in data:
            CONFIG['alert_threshold_watts'] = float(data['alert_threshold_watts'])
        return jsonify({'status': 'success', 'config': CONFIG})
    return jsonify(CONFIG)

@app.route('/api/rooms')
def api_rooms_list():
    """Get list of rooms"""
    rooms = []
    for room_id, room in ROOMS.items():
        rooms.append({
            'id': room_id,
            'name': room['name'],
            'icon': room['icon'],
            'appliance_count': len(room['appliances'])
        })
    return jsonify(rooms)

# ============================================================
# WebSocket Events
# ============================================================

@socketio.on('connect')
def handle_connect():
    """Handle client connection"""
    print(f"Client connected: {request.sid}")
    emit('connected', {'status': 'connected'})

@socketio.on('disconnect')
def handle_disconnect():
    """Handle client disconnection"""
    print(f"Client disconnected: {request.sid}")

@socketio.on('request_update')
def handle_request_update():
    """Handle manual update request"""
    readings = get_all_readings()
    emit('energy_update', readings)

# ============================================================
# Background Tasks
# ============================================================

def background_updates():
    """Send periodic updates to connected clients"""
    while True:
        time.sleep(2)  # Update every 2 seconds
        readings = get_all_readings()
        socketio.emit('energy_update', readings)

# Start background thread
update_thread = threading.Thread(target=background_updates, daemon=True)

# ============================================================
# Main
# ============================================================

if __name__ == '__main__':
    print("=" * 50)
    print("  Smart Home Energy Monitor - Backend API")
    print("=" * 50)
    print(f"  Mode: {'Simulation' if CONFIG['simulation_mode'] else 'Production'}")
    print(f"  Voltage: {CONFIG['voltage']}V")
    print(f"  Rate: {CONFIG['rate_per_kwh']} {CONFIG['currency']}/kWh")
    print(f"  Rooms: {len(ROOMS)}")
    print("=" * 50)
    print("  Starting server on http://localhost:5000")
    print("=" * 50)

    update_thread.start()
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)
