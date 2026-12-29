#!/bin/bash

# Set an environment variable
export ENVIRONMENT="development"
export MINIO_URL="minio-dev.gonapp.net" 
export MINIO_ACCESS_KEY="ftavn" 
export MINIO_SECRET_KEY="${MINIO_SECRET_KEY:?Set MINIO_SECRET_KEY}" 
export MINIO_SECURE="false" 
export MINIO_BUCKET_NAME="workspaceattachmentsdev" 
export MINIO_STORED="stored/minio/" 
export SQLALCHEMY_DATABASE_URI="postgresql://YOUR_DB_USER:YOUR_DB_PASSWORD@localhost:5432/devworkspacedb"
export REDIS_ADDRESS_URI="localhost"
export SESSION_REDIS_DB=0
export EMAIL_ACCOUNT="nva.clsp@gmail.com"
export EMAIL_PASSWORD="${EMAIL_PASSWORD:?Set EMAIL_PASSWORD}"

# Run the Python script
python manage.py send_mail_message