define(function (require) {
	"use strict";

	var $ = require('jquery'),
		_ = require('underscore'),
		Gonrin = require('gonrin');
	var navdata = require('app/base/nav/nav');

	return Gonrin.Router.extend({
		routes: {
			"index": "index",
			"login": "login",
			"logout": "logout",
			"*path": "defaultRoute"
		},

		index: function () {
			var needChangePw = !!(this.getApp().backendUser && this.getApp().backendUser.require_change_passwd);
			if (needChangePw) {
				this.navigate("change_password?require_change_passwd=true", { trigger: true, replace: true });
				return;
			}
			var isStudent = this.getApp().isStudent && this.getApp().isStudent();
			this.navigate(isStudent ? "projects" : "dashboard", { trigger: true, replace: true });
		},

		login: function () {
			return;
		},

		logout: function () {
			var self = this;
			$.ajax({
				url: self.getApp().serviceURL + '/logout',
				dataType: "json",
				success: function () {
					self.getApp().getCurrentUser();
				}
			});
		},

		defaultRoute: function () {
			var isStudent = this.getApp().isStudent && this.getApp().isStudent();
			this.navigate(isStudent ? "projects" : "dashboard", { trigger: true, replace: true });
		},

		registerAppRoute: function () {
			var self = this;
			if (self._routesRegistered) {
				if (Backbone.History.started && Backbone.history.loadUrl) {
					Backbone.history.loadUrl(Backbone.history.getFragment());
				}
				return;
			}
			self._routesRegistered = true;
			self._routeSeq = 0;

			$.each(navdata, function (idx, entry) {
				if (entry && entry.collectionName && (entry.type === "view") && (entry['$ref'])) {
					var entry_path = _.result(entry, 'route');
					self.route(entry_path, entry.collectionName, function () {
						// Force password change on first login (mirrors enocloud require_change_passwd)
						var needChangePw = !!(self.getApp().backendUser && self.getApp().backendUser.require_change_passwd);
						if (needChangePw && entry_path !== 'change_password') {
							self.navigate('change_password?require_change_passwd=true', { trigger: true, replace: true });
							return;
						}

						// Route guard: Restrict students to only their permitted pages
						const isStudent = self.getApp().isStudent && self.getApp().isStudent();
						const isLecturer = self.getApp().isLecturer && self.getApp().isLecturer();
						const allowedStudentRoutes = ['weekly', 'milestones', 'calendar', 'defense', 'projects', 'lecturers', 'members', 'pinboard', 'tickets', 'chat', 'change_password'];
						if (isStudent && allowedStudentRoutes.indexOf(entry_path) === -1) {
							if (self.getApp().showToast) {
								self.getApp().showToast('Sinh viên không có quyền truy cập trang quản trị này.', 'warning');
							}
							self.navigate('projects', { trigger: true, replace: true });
							return;
						}

						// Route guard: GVHD cannot access the Lecturers list page (other GVHDs)
						if (isLecturer && entry_path === 'lecturers') {
							self.navigate('students', { trigger: true, replace: true });
							return;
						}

						// Route guard: Only Admin can access #settings, #project-approval, #catalog and #activity-log
						const isAdmin = self.getApp().isAdmin && self.getApp().isAdmin();
						if (!isAdmin && (entry_path === 'settings' || entry_path === 'project-approval' || entry_path === 'catalog' || entry_path === 'activity-log')) {
							if (self.getApp().showToast) {
								self.getApp().showToast('Chỉ Quản trị viên mới có quyền truy cập trang này.', 'warning');
							}
							self.navigate(isStudent ? 'projects' : 'dashboard', { trigger: true, replace: true });
							return;
						}

						// Legacy #members redirect to split routes
						if (entry_path === 'members') {
							self.navigate(isStudent ? 'lecturers' : 'students', { trigger: true, replace: true });
							return;
						}

						var reqSeq = ++self._routeSeq;
						require([entry['$ref']], function (View) {
							if (reqSeq !== self._routeSeq) return;
							if (View) {
								if (entry_path !== 'chat') self.getApp().chatReturnRoute = window.Backbone.history.getFragment();
								const previousView = self.getApp().currentView;
								if (previousView && typeof previousView.onRouteLeave === 'function') previousView.onRouteLeave();
								var $mount = $('#main-content');
								self.getApp().$content = $mount;
								var view = new View({
									el: $mount,
									viewData: entry.viewData
								});
								self.getApp().currentView = view;
								view.render();
							}
						});
					});
				}
			});

			if (!Backbone.History.started) {
				Backbone.history.start();
			}

			// Sync active class on sidebar navigation
			var updateActiveNav = function() {
				var isStudent = self.getApp().isStudent && self.getApp().isStudent();
				var fallback = isStudent ? 'projects' : 'dashboard';
				var currentFragment = Backbone.history.getFragment() || fallback;
				var routePath = currentFragment.split("?")[0].replace('#', '');
				if (!routePath || routePath === 'index' || (isStudent && routePath === 'dashboard')) {
					routePath = fallback;
				}
				if (routePath === 'kanban' || routePath === 'task' || routePath === 'timeline') {
					routePath = 'tasks';
				}
				$('.nav-item').removeClass('active');
				const $activeNav = $('.nav-item[data-tab="' + routePath + '"]').addClass('active');
				if ($activeNav.length && $activeNav[0] && typeof $activeNav[0].scrollIntoView === 'function') {
					$activeNav[0].scrollIntoView({ block: 'nearest' });
				}
				$('body').toggleClass('v3-pw-screen-mode', routePath === 'change_password');
				const $globalSearch = $('#global-header-search');
				if ($globalSearch.length && $globalSearch.val()) {
					$globalSearch.val('');
				}
			};

			Backbone.history.on('route', updateActiveNav);
			updateActiveNav();
		}
	});
});
