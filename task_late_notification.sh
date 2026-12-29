#!/bin/bash
echo "Create by vietanh294"

source ../bin/activate

export $(grep -v '^#' env/devenv | xargs)

python manage.py task_late_notification_job

echo "Done job!"
