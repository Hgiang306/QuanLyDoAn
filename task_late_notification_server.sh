#!/bin/bash
echo "Create by vietanh294"

cd /opt/deploy/upgo-workspace/repo
source ../bin/activate

export $(grep -v '^#' /opt/deploy/upgo-workspace/liveenv | xargs)

python manage.py task_late_notification_job

echo "Done job!"
