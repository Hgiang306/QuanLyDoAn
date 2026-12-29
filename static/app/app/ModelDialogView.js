define(function (require) {
	"use strict";
	var $ = require('jquery'),
		_ = require('underscore'),
		Gonrin = require('gonrin');

	var template = require('text!./tpl/model.html'),
		schema = require('json!schema/AppSchema.json');
	var services_data = require("json!app/common/services.json");

	return Gonrin.ModelDialogView.extend({
		template: template,
		modelSchema: schema,
		urlPrefix: "/api/v1/",
		collectionName: "app",
		bindings: "data-app-bind",
		uiControl: {
			fields: [
				{
					field: "active",
					uicontrol: "combobox",
					textField: "text",
					valueField: "value",
					dataSource: [
						{ text: "Hoạt động", value: true },
						{ text: "Khoá", value: false }
					],
					value: true
				},
				//				{
				//					field: "type",
				//					uicontrol: "combobox",
				//					textField: "description",
				//					valueField: "type",
				//					dataSource: services_data,
				//				},
			],
		},
		tools: [
			{
				name: "defaultgr",
				type: "group",
				groupClass: "toolbar-group",
				buttons: [
					{
						name: "back",
						type: "button",
						buttonClass: "btn-default btn-sm",
						label: "Đóng",
						command: function () {
							var self = this;
							self.close();
						}
					},
					{
						name: "save",
						type: "button",
						buttonClass: "btn-primary btn-sm",
						label: "TRANSLATE:SAVE",
						command: function () {
							var self = this;

							self.model.save(null, {
								success: function (model, respose, options) {
									self.getApp().notify("Lưu thông tin thành công");
									self.trigger("close", self.model.toJSON());
									self.close();


								},
								error: function (model, xhr, options) {
									self.getApp().notify('Lưu thông tin không thành công!');

								}
							});
						}
					},
					{
						name: "delete",
						type: "button",
						buttonClass: "btn-danger btn-sm",
						label: "TRANSLATE:DELETE",
						command: function () {
							var self = this;
							self.model.destroy({
								success: function (model, response) {
									self.getApp().notify('Delete successfully!');
									self.trigger("delete", self.model.toJSON());
									self.close();


								},
								error: function (model, xhr, options) {
									self.getApp().notify('Xoá dữ liệu không thành công!');

								}
							});
						}
					},
				],
			}],
		render: function () {
			var self = this;

			var id = null;
			var current_tenant = self.getApp().data("current_tenant");
			if (current_tenant === null || current_tenant === undefined) {
				self.getApp().notify('Không tìm thấy ');
				self.close();
				self.getApp().getRouter().navigate("tenant/collection");
				return;
			} else {
				id = self.viewData.id;
				var tenant_id = self.viewData.tenant_id;
				self.model.set("tenant_id", tenant_id);
			}
			if (id) {
				this.model.set('id', id);
				this.model.fetch({
					success: function (data) {
						self.$el.find("#app_type input").attr({ "readonly": true });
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