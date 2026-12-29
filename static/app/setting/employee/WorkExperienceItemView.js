define(function (require) {
	"use strict";
	var $ = require('jquery'),
		_ = require('underscore'),
		Gonrin = require('gonrin');

	var itemTemplate = require('text!./tpl/employee_work_experience.html'),
		salesorderItemSchema = require('json!schema/EmployeeWorkExperienceSchema.json');
	var Helper = require('app/common/Helper');

	
	return Gonrin.ItemView.extend({
		template: itemTemplate,
		tagName: 'tr',
        bindings:'work-exp-bind',
		modelSchema: salesorderItemSchema,
		urlPrefix: "/api/v1/",
		collectionName: "employee_work_experience",
		// filteredItems: [],
		foreignRemoteField: "id",
		foreignField: "employee_id",
		uiControl: {
			fields: [
				
				
			]
		},
		render: function () {
			const self = this;

            self.$el.find("#from_date").datepicker({
                // additional CSS class
                classes: "",
                // language
                language: "en",
                // start date
                startDate: new Date(),
                // toDate();
                // custom date format
                dateFormat: "dd/mm/yyyy",
                // position
                position: "bottom left",
                offset: 12,
                timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("from_date", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("from_date")) {
                self.$el.find("#from_date").datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("from_date")) * 1000))
            }

            self.$el.find("#to_date").datepicker({
                // additional CSS class
                classes: "",
                // language
                language: "en",
                // start date
                startDate: new Date(),
                // toDate();
                // custom date format
                dateFormat: "dd/mm/yyyy",
                // position
                position: "bottom left",
                offset: 12,
                timepicker: true,
                dateTimeSeparator: " ",
                timeFormat: "hh:ii",
                // callback events
                onSelect: function (datetime) {
                    var timestamp = Helper.stringToTimestampSecond(datetime);
                    self.model.set("to_date", timestamp);
                },
                onShow: function (event) { },
                onHide: function (event) { },
            });
            if (!!self.model.get("to_date")) {
                self.$el.find("#to_date").datepicker().data("datepicker").selectDate(
                    new Date(parseInt(self.model.get("to_date")) * 1000))
            }

			this.applyBindings();

			
			self.$el.find("#item-remove").unbind("click").bind("click", function () {
				self.remove(true);
			});
			
			// self.model.on("change", function (event) {
			// 	self.calculateTotalAmounts();
			// })

		},
		
	});
});