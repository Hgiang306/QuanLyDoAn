define(function (require) {
	"use strict";
	var $ = require('jquery'),
		_ = require('underscore'),
		Gonrin = require('gonrin');
	var template = require('text!./tpl/collection.html');
	// var	schema = require('json!schema/AppSchema.json');
	var temaplate_item_tpl = require('text!./tpl/app_item.html');

	// var SERVICES = require("json!app/common/services.json");

	var DOMAIN_MAP = {
		"https://account.upgo.vn": "https://upstart.vn/accounts",
		"https://crm.upgo.vn": "https://upstart.vn/crm",
		"https://bot.upgo.vn": "https://upstart.vn/chatbot",
		"https://wifi.upgo.vn": "https://upstart.vn/wifi",
		"https://site.upgo.vn": "https://upstart.vn/site",
	}

	let account_app ={
		"active": true,
		"app_url": "https://account.upgo.vn",
		"description": "Account",
		"extra_data": null,
		"id": "3035340187816294",
		"image_url": "https://s3.upgo.vn/upgopublic/upgo-logo.png",
		"is_app_active": "active",
		"is_beta": false,
		"name": "UpGO ACCOUNT",
		"sort_number": 0,
		"thumbnail": "https://s3.upgo.vn/upgopublic/upgo-logo.png",
		"type": "account"
	};
	return Gonrin.View.extend({
		template: template,
		// modelSchema: schema,
		urlPrefix: "/api/v1/",
		collectionName: "app",
		initialize: function () {
		},
		render: function () {
			var self = this;
			let tenant_id = getCookie("X-TENANT-ID");
			$.ajax({
				type: 'GET',
				url: self.getApp().accountServiceURL + '/api/v1/tenant/apps',
				data: {},
				beforeSend: function (request) {
					request.setRequestHeader("tenant_id", tenant_id);
				},
				success: function (response) {
					if (response && response.error_code) {
						// POPUP CREATE TENANT
					} else if (response && Array.isArray(response) && response.length > 0) {									
						let account_tpl = gonrin.template(temaplate_item_tpl)(account_app);
						$(account_tpl).appendTo(self.$el.find("#apps-container")).fadeIn();
						var app_list = lodash.orderBy(response, ['sort_number'], ['asc']);
						app_list.forEach((app, index) => {
							console.log("app================================",app);
							app['is_app_active'] = 'active';
							if (window.location.href.startsWith(DOMAIN_MAP[app.app_url]) === true) {
								app.app_url = DOMAIN_MAP[app.app_url];
							}
							if (app && app.active == false) {
								app['is_app_active'] = '';
								app['app_url'] = 'javascript:void(0);';
							}
							var tpl = gonrin.template(temaplate_item_tpl)(app);
							$(tpl).appendTo(self.$el.find("#apps-container")).fadeIn();
						});

					}
				},
				error: function (xhr) {
					var error = xhr.responseJSON;
					if (error && error.error_code == "TENANT_UNKNOWN") {
						self.getApp().tenantSelectionView.dialog();
					} else if (error && error.error_code == "AUTH_ERROR") {

					} else if (error && error.error_message) {
						self.getApp().notify({ 'message': error.error_message }, { 'type': 'danger' });
					} else {
						self.getApp().notify({ 'message': 'Không tải được dữ liệu, thử refresh lại!' }, { 'type': 'danger' });
					}
				}
			});
		},

	});

});