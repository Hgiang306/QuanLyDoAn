#!/bin/bash

[ -f "/mnt/d/QuanLyDoAn/bin/activate" ] && source /mnt/d/QuanLyDoAn/bin/activate
# Set environment variables from env/devenv
set -a
source env/devenv
set +a
# Run the Python script
python manage.py run
