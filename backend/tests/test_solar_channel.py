import pytest

from app.services import solar_channel


class FakeQuery:
    def __init__(self, store, table):
        self.store = store
        self.table_name = table
        self.filters = {}

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def limit(self, *_args):
        return self

    def upsert(self, row, **_kwargs):
        self.store[self.table_name][row["user_id"]] = dict(row)
        return self

    def execute(self):
        rows = list(self.store[self.table_name].values())
        rows = [row for row in rows if all(row.get(k) == v for k, v in self.filters.items())]
        if self.table_name == "solar_channels" and "channel_id" in self.filters:
            rows = [row for row in rows if row.get("channel_id") == self.filters["channel_id"]]
        return type("Result", (), {"data": rows})()


class FakeSupabase:
    def __init__(self):
        self.store = {"solar_channels": {}, "sensor_readings": []}

    def table(self, name):
        return FakeQuery(self.store, name)


def test_numeric_channel_id_is_accepted_and_read_key_is_not_returned(monkeypatch):
    db = FakeSupabase()
    verified = []
    monkeypatch.setattr(solar_channel, "get_supabase", lambda: db)
    monkeypatch.setattr(solar_channel, "fetch_feeds",
                        lambda results, **kwargs: verified.append((results, kwargs)) or [])

    saved = solar_channel.save_channel("user-1", "3595319", "PRIVATE_READ_KEY", "Home Panel")

    assert verified == [(1, {"channel_override": "3595319", "key_override": "PRIVATE_READ_KEY"})]
    assert saved["channel_id"] == "3595319"
    assert saved["device_name"] == "Home Panel"
    assert "read_api_key" not in saved


def test_non_numeric_channel_id_is_rejected_before_network_call(monkeypatch):
    called = []
    monkeypatch.setattr(solar_channel, "fetch_feeds", lambda *args, **kwargs: called.append(True))
    with pytest.raises(solar_channel.SolarChannelError) as exc:
        solar_channel.save_channel("user-1", "35A95319", "PRIVATE_READ_KEY")
    assert exc.value.status == 422
    assert "numeric" in exc.value.message
    assert called == []


def test_invalid_thingspeak_read_key_is_reported_clearly(monkeypatch):
    def reject(*_args, **_kwargs):
        raise solar_channel.ThingSpeakError("ThingSpeak returned HTTP 403")

    monkeypatch.setattr(solar_channel, "fetch_feeds", reject)
    with pytest.raises(solar_channel.SolarChannelError) as exc:
        solar_channel.save_channel("user-1", "3595319", "WRONG_KEY")
    assert exc.value.status == 422
    assert "Read API Key" in exc.value.message
