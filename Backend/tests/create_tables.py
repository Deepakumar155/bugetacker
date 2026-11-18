from core.database import Base, engine

# Import all models so SQLAlchemy registers their metadata
from models import User, Role, Tenant

try:
    Base.metadata.create_all(bind=engine)
    print("Database tables created successfully!")

    print("Created tables:")
    for table in Base.metadata.sorted_tables:
        print("-", table.name)

except Exception as e:
    print("Error creating tables:", e)
