define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');
    const template = require('text!./tpl/full-calendar.html');
    let menu_template = require('text!app/menu/menu_payroll_view.html');
    const schema = {};

    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "report/employee/time_logs",
        render: function () {
            var self = this;
            self.$el.find("#menu-container").html(menu_template);
            self.applyBindings();        
            $.ajax({
                type: "GET",
                url: self.getApp().serviceURL + self.urlPrefix + self.collectionName,
                data: {
                    q: JSON.stringify({
                        'filters': {
                            '$and': []
                        }
                    })
                },
                success: function (response) {                     
                    self.renderCalendar(null);
                    // if (response && response.objects) {
                    //     const events = response.objects.map(item => {
                    //         if (item.schedule_interval && item.schedule_interval == '@daily') {
                    //             const timestr = `${item.year}-${item.month}-${item.day}T${item.hour}:${item.minute}:00`;
                    //             console.log('timestr ', timestr);
                    //             return {
                    //                 id: item._id,
                    //                 title: item.title,
                    //                 start: timestr,
                    //                 end: timestr,
                    //                 allDay: false, // full of day
                    //                 startRecur: timestr,
                    //                 background: "#5d93b3",
                    //                 color: "#5d93b3",
                    //                 textColor: "#f3f3f3"
                    //             }
                    //         } else {
                    //             const timestr = `${item.year}-${item.month}-${item.day}T${item.hour}:${item.minute}:00`;
                    //             console.log('timestr ', timestr);
                    //             return {
                    //                 id: item._id,
                    //                 title: item.title,
                    //                 start: timestr,
                    //                 end: timestr
                    //             }
                    //         }
                    //     });
                    //     self.renderCalendar(events);
                    // }
                },
                error: function (xhr) {
                    self.renderCalendar(null);
                }
            });
        },
        renderCalendar: function (events) {
            const self = this;
            const calendarEl = document.getElementById("calendar");
            const calendar = new FullCalendar.Calendar(calendarEl, {
                initialView: 'dayGridMonth',
                header: {
                    left: 'month,agendaWeek,agendaDay',
                    center: 'title',
                    right: 'today prev,next'
                },
                dateClick: function (event) {
                    console.log('dateClick ', event);
                    // alert('a day has been clicked!');
                },
                eventClick: function (info) {
                    console.log('info ', info);
                    console.log('Event: ' + info.event.title);
                    console.log('Coordinates: ' + info.jsEvent.pageX + ',' + info.jsEvent.pageY);
                    console.log('View: ' + info.view.type);
                    // change the border color just for fun
                    // info.el.style.borderColor = 'red';
                },
                eventSources: [
                    {
                        events: events ? events : [
                            {
                                title: 'Daily Meeting',
                                start: '2021-05-25T09:00:00',
                                end: '2021-05-25T09:30:00',
                                allDay: false, // full of day
                                startRecur: '2021-05-25T09:00:00',
                                // endRecur: '2021-05-31T10:00',
                                background: "#5d93b3",
                                color: "#5d93b3",
                                textColor: "#f3f3f3"
                            },
                            {
                                title: 'PI Meeting',
                                start: '2021-05-27T09:00:00',
                                end: '2021-05-28T17:30:00'
                            }
                        ]
                    }
                ]

            });
            calendar.render();
        }
    });

});