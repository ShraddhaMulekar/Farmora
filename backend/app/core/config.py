from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "85 East API"
    environment: str = "development"

    cors_origins: str = "http://localhost:8081,http://localhost:19006"

    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "east85"

    firebase_credentials_path: str = "firebase-service-account.json"
    firebase_credentials_json: str = ""

    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
