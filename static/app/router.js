define(function (require) {
	"use strict";

	var $ = require('jquery'),
		Gonrin = require('gonrin');
	var navdata = require('app/base/nav/nav');
	var NotFound = require('app/base/NotFound');
	if (mode && mode == 'sales') {
		navdata = require('app/base/nav/sales-nav');
	}

	return Gonrin.Router.extend({
		routes: {
			"index": "index",
			"login": "login",
			"logout": "logout",
			"error": "error_page",
			"*path": "defaultRoute"
		},

		/**
		 * come here only one time when init router
		 */
		index: function () {
		},

		login: function () {
			return;
		},

		logout: function () {
			var self = this;
			$.ajax({
				url: self.getApp().serviceURL + '/logout',
				dataType: "json",
				success: function (data) {
					$('body').find(".app").empty();
					self.getApp().getCurrentUser();
					return;
				},
				error: function (XMLHttpRequest, textStatus, errorThrown) {
					self.getApp().notify({ title: "ERROR", message: self.getApp().translate("LOGOUT_ERROR"), type: "error" });
					return;
				}
			});
		},

		defaultRoute: function () {
			var currentURL = window.location.href;
			if (mode == 'sales') {
				if (currentURL && currentURL.indexOf("#") < 0) {
					this.navigate("call");
					return;
				} else {
					var splitHash = currentURL.split("#");
					if (!splitHash[1]) {
						this.navigate("call");
						return;
					}
					$('#side-menu li a[for="' + Backbone.history.getFragment() + '"]').trigger('click');
				}
			} else {
				if (currentURL && currentURL.indexOf("#") < 0) {
					this.navigate("index");
					return;
				} else {
					var splitHash = currentURL.split("#");
					if (!splitHash[1]) {
						this.navigate("index");
						return;
					}
					$('#side-menu li a[for="' + Backbone.history.getFragment() + '"]').trigger('click');
				}
			}
			return;
		},

		registerAppRoute: function () {
			var self = this;
			$.each(navdata, function (idx, entry) {
				if (entry && entry.collectionName && (entry.type === "view") && (entry['$ref'])) {
					var entry_path = _.result(entry, 'route');
					self.route(entry_path, entry.collectionName, function () {
						require([entry['$ref']], function (View) {
							var view = new View({
								el: self.getApp().$content,
								viewData: entry.viewData
							});
							view.render();
							// gonrinApp().multi_language(self.$el);
							self.getApp().multi_language(view.$el);
						});
					});
				}
			});
			Backbone.history.start();
			var currentFragment = Backbone.history.getFragment();
			let routePath = currentFragment.split("?")[0];
			if (navdata && Array.isArray(navdata)) {
				navdata.forEach((nav) => {
					if (nav.route && nav.route.split("(")[0] == routePath) {
						let title_text = self.getApp().translate(nav?.title_translate);
						if (!nav?.title_translate) { title_text = nav.title; }
						$("title").html(title_text);
						// $("title").html(self.getApp().translate(nav.title));
					}
				});
			}
			Backbone.history.on('route', function () {
				var currentFragment = Backbone.history.getFragment();
				let routePath = currentFragment.split("?")[0];
				if (navdata && Array.isArray(navdata)) {
					let found = false;
					navdata.forEach((nav) => {
						if (nav.route && nav.route.split("(")[0] == routePath) {
							found = true;
							let title_text = self.getApp().translate(nav?.title_translate);
							if (!nav?.title_translate) { title_text = nav.title; }
							$("title").html(title_text);
						}
					});
					if (found === false) {
						self.notFoundPage();
					}
				}
				if (self.getApp().refreshSalesContactTimer) {
					clearInterval(self.getApp().refreshSalesContactTimer);
				}
			});
		},

		error_page: function () {
			var app = this.getApp();
			if (app.$content) {
				app.$content.html("Error Page");
			}
			return;
		},
		notFoundPage: function () {
			let notFoundPage = new NotFound({
				'el': $('body').find("#wrapper .container-fluid")
			});
			notFoundPage.render();
		}
	});
});
