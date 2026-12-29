define(function (require) {
	"use strict";
	var $ = require('jquery'),
		_ = require('underscore'),
		Gonrin = require('gonrin');

	var template = require('text!./tpl/model.html'),
		schema = require('json!schema/AppSchema.json');
	var services_data = require("json!app/common/services.json");

	return Gonrin.ModelView.extend({
		template: template,
		modelSchema: schema,
		urlPrefix: "/api/v1/",
		collectionName: "app",
		bindings: "data-app-bind",
		uiControl: {
			fields: [
				// {
				// 	field: "active",
				// 	uicontrol: "combobox",
				// 	textField: "text",
				// 	valueField: "value",
				// 	dataSource: [
				// 		{ text: "Hoạt động", value: true },
				// 		{ text: "Khoá", value: false }
				// 	],
				// 	value: true
				// },
			],
		},
		tools: [
			{
				name: "back",
				type: "button",
				buttonClass: "btn-default btn-sm  margin-right-left-5",
				label: 'Quay Lại',
				command: function () {
					var self = this;
					Backbone.history.history.back();
				}
			},
			{
				name: "defaultgr",
				type: "group",
				groupClass: "toolbar-group",
				buttons: [
					{
						name: "save",
						type: "button",
						buttonClass: "btn-primary btn-sm",
						label: "Đổi mật khẩu ứng dụng",
						command: function () {
							var self = this;
							var current_tenant = self.getApp().data('current_tenant');
							if (current_tenant === null || current_tenant === undefined) {
								self.getApp().notify("Không tìm thấy thương hiệu");
								return;
							}
							var data_change = JSON.stringify({ "tenant_id": current_tenant.id, "appkey": self.model.get("id") });
							$.ajax({
								url: self.getApp().serviceURL + "/api/v1/app/change_secret",
								data: data_change,
								type: "POST",
								success: function (response) {
									self.getApp().notify("Đổi mật khẩu ứng dụng thành công");
									self.model.set("secret", response.secret);
									self.applyBindings();
									return;
								},
								error: function (xhr, status, error) {
									try {
										self.getApp().notify({ message: $.parseJSON(xhr.responseText).error_message }, { type: "danger", delay: 1000 });
									}
									catch (err) {
										self.getApp().notify({ message: xhr.responseText }, { type: "danger", delay: 1000 });
									}
									return;
								},
							});
						}
					},
				],
			}],
		render: function () {
			var self = this;
			var id = this.getApp().getRouter().getParam("app_id");
			var current_tenant = self.getApp().data("current_tenant");
			if (current_tenant === null || current_tenant === undefined) {
				self.getApp().notify('Không tìm thấy ');
				self.getApp().getRouter().navigate("tenant/collection");
				return;
			} else {
				var tenant_id = current_tenant.id;
				self.model.set("tenant_id", tenant_id);
			}
			$(".side-menu-item-apps").addClass("active")

			if (id) {
				this.model.set('id', id);
				this.model.fetch({
					success: function (data) {
						//        				self.model.set(data);
						self.applyBindings();
					},
					error: function () {
						self.getApp().notify("Lỗi không truy vấn được thông tin ứng dụng");
					},
				});
			}
		},
	});

});