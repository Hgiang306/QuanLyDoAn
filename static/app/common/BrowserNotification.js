define(function (require) {
    "use strict";

    return class BrowserNotification {
        constructor() {
            // request permission on page load
            document.addEventListener('DOMContentLoaded', function () {
                if (!Notification) {
                    alert('Desktop notifications not available in your browser. Try Chromium.');
                    return;
                }

                if (Notification.permission !== 'granted')
                    Notification.requestPermission();
            });
        }

        notify(options = {
            'title': 'Thông báo',
            'url': 'https://crm.upgo.vn'
        }) {
            if (Notification.permission !== 'granted')
                Notification.requestPermission();
            else {
                var notification = new Notification(options.title, {
                    // icon: static_url + '/images/icons/favicon.ico',
                    body: options.body
                });
                notification.onclick = function () {
                    window.open(options.url);
                };
            }
        }
    }
});
