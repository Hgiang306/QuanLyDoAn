define("jquery", [], function () {
  return jQuery;
});

require.config({
  baseUrl: static_url + "/lib",
  paths: {
    app: "../app",
    schema: "../schema",
    vendors: "../vendors",
    constant: '../app/constant',
    constant_static: '../../constant',
  },
  shim: {
    gonrin: {
      deps: ["underscore", "jquery", "backbone"],
      exports: "Gonrin",
    },
    backbone: {
      deps: ["underscore", "jquery"],
      exports: "Backbone",
    },
    underscore: {
      exports: "_",
    },
  },
  config: {
    text: {
      useXhr: function (url, protocol, hostname, port) {
        return true;
      },
    },
  },
});
class Loader {
  constructor() {
    this.timer = null;
    this.delay = true;
    this.hideFlag = false;
  }
  show(content = null) {
    const self = this;
    $("body #preloader").show();
  }
  hide() {
    $("body #preloader").hide();
  }
}

window.loader = new Loader();

window.clone = function (obj) {
  return JSON.parse(JSON.stringify(obj));
};

require([
  "jquery",
  "gonrin",
  "app/router",
  "i18n!app/nls/lang",
  "i18n!app/nls/lang_en",
  "i18n!app/nls/lang_vn",
  "vendors/store",
  "vendors/lodash/lodash",
  "text!app/base/tpl/new_layout.html",
  "text!app/base/tpl/sales_layout.html",
  "app/common/BrowserNotification",
  "app/app/CollectionView"
], function (
  $, Gonrin, Router,
  lang, lang_en, lang_vi,
  storejs, lodash,
  layout, salesLayout,
  BrowserNotification,
  WidgetView
) {
  $.ajaxSetup({
    headers: {
      "content-type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
  window.lodash = lodash;
  window.lang = lang;
  moment.tz.setDefault("Asia/Ho_Chi_Minh");
  window.browserNotification = new BrowserNotification();

  var app = new Gonrin.Application({
    serviceURL: host,
    staticURL: static_url,
    staticFileUrl: "https://devstatic.upgo.vn/crm/file",
    accountServiceURL: account_url,
    ZaloAppID: null,
    verifyApi: host + "/api/v1/verify-info",
    userConfig: null,
    router: new Router(),
    lang: lang, lang_en: lang_en, lang_vi: lang_vi,
    fields: {
      contact: [
        "contact_no",
        "contact_name",
        "phone",
        "address",
        "channels",
        "created_at",
      ],
    },

    initialize: function () {
      var self = this;
      // this.getRouter().registerAppRoute();
      // loader.show();
      console.log("serviceURL======", self.serviceURL, self.accountServiceURL, self.staticFileUrl);
      this.getCurrentUser();
    },

    registerNavbar: function () {
      $.each($("#side-menu li a"), (index, element) => {
        $(element)
          .unbind("click")
          .bind("click", () => {
            $.each($("#side-menu li a"), (idx, ele) => {
              $(ele).removeClass("active");
              $(ele).parent().removeClass("active");
            });
            $(element).addClass("active");
            $(element).parent().addClass("active");
          });
      });
      $(
        '#side-menu li a[for="' + Backbone.history.getFragment() + '"]'
      ).addClass("active");
      $('[data-toggle="tooltip"]').tooltip();
    },
    getCurrentUser: function (options = {}) {
      var self = this;
      $.ajax({
        url: self.serviceURL + "/current_user",
        dataType: "json",
        success: function (data) {
          console.log("getCurrentUser=============", data);
          // loader.hide();
          self.getRouter().registerAppRoute();
          self.postLogin(data);
          if (options.navigate) {
            self.getRouter().navigate(options.navigate);
          }
        },
        error: function (XMLHttpRequest, textStatus, errorThrown) {
          var continueURL = encodeURIComponent(host);
          console.log(self.accountServiceURL + "#login?continue=" + continueURL);
          window.location.replace(
            self.accountServiceURL + "#login?continue=" + continueURL
          );
          // self.serviceURL = `http://localhost:9033`;
          // let hard_code_data = {
          //   "id": "3f0213f3-daa9-4204-8159-75ad7ca6e015",
          //   "display_name": "admin",
          //   "phone": "0948172916",
          //   "phone_country_prefix": null,
          //   "phone_national_number": null,
          //   "email": "nva.clsp@gmail.com",
          //   "password": "$2b$12$U7DeMiQndHSOP0JzuR9IseM2mejiOJHvx3jSSf079zPoVwY254SIK",
          //   "avatar_url": null,
          //   "salt": "8e0aeqgjwlfc2jjkmebe5b629q7e9wg4",
          //   "gender": null,
          //   "birthday": null,
          //   "address": null,
          //   "address_district": null,
          //   "address_city": null,
          //   "address_country": "VN",
          //   "confirmed_at": null,
          //   "active": true,
          //   "last_login_tenant": "tn7651263615198238",
          //   "tenants": [
          //     {
          //       "id": "tn0126907060751725",
          //       "tenant_no": "tn0126907060751725",
          //       "tenant_name": "fdgfdgdf",
          //       "business_line": "cafe",
          //       "phone": null,
          //       "email": null,
          //       "image_url": null,
          //       "address": null,
          //       "district_code": null,
          //       "district": null,
          //       "city_code": null,
          //       "city": null,
          //       "country": null,
          //       "description": null,
          //       "active": true,
          //       "extra_data": null,
          //       "created_at": 1720752594687,
          //       "created_by": "3f0213f3-daa9-4204-8159-75ad7ca6e015",
          //       "updated_at": null,
          //       "deleted_at": null,
          //       "role": "admin",
          //       "status": "active"
          //     },
          //     {
          //       "id": "tn6434843397656835",
          //       "tenant_no": "tn6434843397656835",
          //       "tenant_name": "thuong hiệu 01",
          //       "business_line": "restaurant",
          //       "phone": null,
          //       "email": null,
          //       "image_url": null,
          //       "address": null,
          //       "district_code": null,
          //       "district": null,
          //       "city_code": null,
          //       "city": null,
          //       "country": null,
          //       "description": null,
          //       "active": true,
          //       "extra_data": null,
          //       "created_at": 1720753062025,
          //       "created_by": "3f0213f3-daa9-4204-8159-75ad7ca6e015",
          //       "updated_at": null,
          //       "deleted_at": null,
          //       "role": "admin",
          //       "status": "active"
          //     },
          //     {
          //       "id": "tn8370439022104173",
          //       "tenant_no": "tn8370439022104173",
          //       "tenant_name": "thương hiệu 01",
          //       "business_line": "restaurant",
          //       "phone": null,
          //       "email": null,
          //       "image_url": null,
          //       "address": null,
          //       "district_code": null,
          //       "district": null,
          //       "city_code": null,
          //       "city": null,
          //       "country": null,
          //       "description": null,
          //       "active": true,
          //       "extra_data": null,
          //       "created_at": 1720753437753,
          //       "created_by": "3f0213f3-daa9-4204-8159-75ad7ca6e015",
          //       "updated_at": null,
          //       "deleted_at": null,
          //       "role": "admin",
          //       "status": "active"
          //     },
          //     {
          //       "id": "tn7651263615198238",
          //       "tenant_no": "tn7651263615198238",
          //       "tenant_name": "thương hiệu 2",
          //       "business_line": "restaurant",
          //       "phone": null,
          //       "email": null,
          //       "image_url": null,
          //       "address": null,
          //       "district_code": null,
          //       "district": null,
          //       "city_code": null,
          //       "city": null,
          //       "country": null,
          //       "description": null,
          //       "active": true,
          //       "extra_data": null,
          //       "created_at": 1720915531017,
          //       "created_by": "3f0213f3-daa9-4204-8159-75ad7ca6e015",
          //       "updated_at": null,
          //       "deleted_at": null,
          //       "role": "admin",
          //       "status": "active"
          //     }
          //   ],
          //   "current_tenant_id": "tn7651263615198238"
          // };
          // self.getRouter().registerAppRoute();
          // self.postLogin(hard_code_data);
          // if (options.navigate) {
          //   self.getRouter().navigate(options.navigate);
          // }
        },
      });
    },
    postLogin: function (data) {
      const self = this;
      self.currentUser = new Gonrin.User(data);
      ////
      let current_user_id = data?.id ?? '';
      document.cookie = "X-USER-ID=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      document.cookie = "X-USER-ID=" + current_user_id;
      let current_tenant_id = data?.current_tenant_id ?? '';
      if (!current_tenant_id) {
        current_tenant_id = data?.tenant_id ?? '';
      }
      document.cookie = "X-TENANT-ID=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
      document.cookie = "X-TENANT-ID=" + current_tenant_id;
      ////
      if (mode && mode == "sales") {
        const translatedLayout = gonrin.template(salesLayout)({
          crm_url: host,
          static_url: static_url,
          account_url: account_url,
          wifi_url: wifi_url,
          chatbot_url: chatbot_url,
        });
        $("#wrapper").html(translatedLayout);
      } else {
        const translatedLayout = gonrin.template(layout)({
          crm_url: host,
          static_url: static_url,
          account_url: account_url,
          wifi_url: wifi_url,
          chatbot_url: chatbot_url,
        });
        $("#wrapper").html(translatedLayout);
      }

      this.$content = $("#wrapper").find(".container-fluid");
      this.$mobileSpace = $("#mobile_space_container");
      this.registerNavbar();
      this.render_language_list();
      this.renderTenantList(data.current_tenant_id, data.tenants);


      $(".profile-pic b").html(
        data.display_name ? data.display_name : data.email
      );
      // var avatar = this.staticURL + "/images/icons/user-icon.png";
      // if (data.avatar_url !== null && data.avatar_url !== undefined) {
      //   avatar = data.avatar_url;
      // }
      // $(".profile-pic .avatar-circle").css({
      //   "background-image": "url(" + avatar + ")",
      // });

      $("#upworkspace_goto_other_app").unbind("click").bind("click", () => {
        if ($("#upworkspace_goto_other_app_popup").hasClass("active")) {
          $("#upworkspace_goto_other_app_popup").removeClass("active");
        } else {
          $("#upworkspace_goto_other_app_popup").addClass("active");
        }
      });

      let widgetView = new WidgetView({
        el: $("#upworkspace_goto_other_app_popup"),
      });
      widgetView.render();

      $("#avar_menu")
        .unbind("click")
        .bind("click", () => {
          if ($("#avar_menu_popup").hasClass("active")) {
            $("#avar_menu_popup").removeClass("active");
          } else {
            $("#avar_menu_popup").addClass("active");
          }
        });

      $("#avar_menu_popup")
        .unbind("click")
        .bind("click", () => {
          console.log("check");
          const self = this;
          $.ajax({
            url: self.serviceURL + "/logout",
            dataType: "json",
            success: function (data) {
              $("body").find(".app").empty();
              self.getCurrentUser();
              return;
            },
            error: function (XMLHttpRequest, textStatus, errorThrown) {
              self.notify({ message: self.getApp().translate("LOGOUT_ERROR") }, { type: "danger" });
              return;
            },
          });
        });

      function registerTopMenuEvents() {
        $.each($("#top_bar_menu_popup a"), (index, element) => {
          $(element)
            .unbind("click")
            .bind("click", () => {
              setTimeout(() => {
                $("#top_bar_menu").click();
              }, 200);
            });
        });
      }

      function check_top_bar() {
        if ($("#top_bar_menu_popup_close").hasClass("d-none")) {
          $("#top_bar_menu_popup_close").removeClass("d-none");
          $("#top_bar_menu_popup_close").addClass("show");
        } else {
          $("#top_bar_menu_popup_close").removeClass("show");
          $("#top_bar_menu_popup_close").addClass("d-none");
        }
        if (window.innerWidth >= 1170) {
          if ($("#top_bar_menu_popup").css("opacity") == 1) {
            $("#top_bar_menu_popup").animate({ left: "-500px", opacity: "-1" });
          } else {
            $("#top_bar_menu_popup").animate({ left: "230px", opacity: "1" });
            registerTopMenuEvents();
          }
        } else if (window.innerWidth >= 768 && window.innerWidth < 1170) {
          if ($("#top_bar_menu_popup").css("opacity") == 1) {
            $("#top_bar_menu_popup").animate({ left: "-500px", opacity: "-1" });
          } else {
            $("#top_bar_menu_popup").animate({ left: "75px", opacity: "1" });
            registerTopMenuEvents();
          }
        } else {
          if ($("#top_bar_menu_popup").css("opacity") == 1) {
            $("#top_bar_menu_popup").animate({ left: "-100%", opacity: "-1" });
          } else {
            $("#top_bar_menu_popup").animate({ left: "0px", opacity: "1" });
            registerTopMenuEvents();
          }
        }
      }

      $("#top_bar_menu_popup_close")
        .unbind("click")
        .bind("click", () => {
          check_top_bar();
        });

      $("#top_bar_menu")
        .unbind("click")
        .bind("click", () => {
          check_top_bar();
        });

      $.each($(".app-version"), (index, element) => {
        $(element).html(release_version);
      });
    },

    reloadCurrentUser: function (callbackFunc) {
      var self = this;
      $.ajax({
        url: self.serviceURL + "/current_user",
        dataType: "json",
        success: function (data) {
          self.currentUser = new Gonrin.User(data);
          if (callbackFunc) {
            callbackFunc(self.currentUser.config_data);
          }
        },
        error: function (XMLHttpRequest, textStatus, errorThrown) {
          self.notify({
            title: "ERROR",
            message: XMLHttpRequest.responseJSON.error_message,
            type: "error",
          });
        },
      });
    },
    renderTenantList: function (current_tenant_id, tenants) {
      const self = this;
      var tenantListEl = $("#header_tenant_select");
      tenantListEl.empty();
      // $(`<option>Chọn thương hiệu</option>`).appendTo(tenantListEl).fadeIn();
      if (tenants && tenants.length > 0) {
        tenants.forEach((tenant, index) => {
          if (tenant.id == current_tenant_id) {
            $(`<option value="${tenant.id}" selected>${tenant.tenant_name}</option>`).appendTo(tenantListEl).fadeIn();
          } else {
            $(`<option value="${tenant.id}">${tenant.tenant_name}</option>`).appendTo(tenantListEl).fadeIn();
          }
        });
      } else {
        $(`<option><i class="fa fa-plus fa-fw" aria-hidden="true"></i> Chưa có thương hiệu</option>`).appendTo(tenantListEl).fadeIn();
      }

      tenantListEl.unbind("change").bind("change", (event) => {
        var val = event.target.value;
        self.setCurrentTenant(val);
      });
    },
    setCurrentTenant: function (tenant_id) {
      const self = this;
      $.ajax({
        url: self.serviceURL + "/tenant/set_current_tenant",
        data: JSON.stringify({
          tenant_id: tenant_id,
        }),
        type: "POST",
        beforeSend: function () {
          self.showloading();
        },
        complete: function () {
          self.hideloading();
        },
        success: function (response) {
          self.currentUser.current_tenant_id = tenant_id;
          self.renderTenantList(tenant_id, self.currentUser.tenants);
          //   self.getRouter().refresh();
          location.reload();
        },
        error: function (xhr) {
          var error = xhr.responseJSON;
          if (error) {
            self.notify({ message: error.error_message, type: "error" });
          } else {
            self.notify({
              title: "ERROR",
              message: "Có lỗi xảy ra, làm mới trang và thử lại!",
              type: "error",
            });
          }
        },
      });
    },
    render_language_list: function (this_el = null) {
      // if (!this_el) { return false; }
      const self = this;

      let the_lang = localStorage.getItem("LANG") || "vi";
      const languages = {
        en: { text: "English", flag: "&#x1F1EC;&#x1F1E7;", language: self.lang_en },
        vi: { text: "Vietnamese", flag: "&#x1F1FB;&#x1F1F3;", language: self.lang_vi }
      };

      window.lang = languages[the_lang]?.language;
      self.lang = languages[the_lang]?.language;
      var language_list_el = $("#header_language_select");
      language_list_el.empty();
      // let { language_text, language_flag } = languages[the_lang];
      for (const key in languages) {
        const lang_obj = languages[key];
        // console.log(key, lang_obj.text, lang_obj.flag);
        // let img_html = `<img src="${static_url}/images/icons/${lang_obj.flag}" style="width: 30px;" />`;
        if (key == the_lang) {
          $(`<option value="${key}" selected>${lang_obj.flag} ${lang_obj.text}</option>`).appendTo(language_list_el).fadeIn();
        } else {
          $(`<option value="${key}">${lang_obj.flag} ${lang_obj.text}</option>`).appendTo(language_list_el).fadeIn();
        }
      }
      language_list_el.unbind("change").bind("change", (event) => {
        var lang_val = event.target.value;

        let selected_lang = languages[lang_val]?.language;
        window.lang = selected_lang;
        self.lang = selected_lang;
        localStorage.setItem("LANG", lang_val);
        location.reload();
        //   self.getRouter().refresh();
      });
    },
    multi_language: function (this_el = null) {
      if (!this_el) { return false; }
      var trans = this_el.find('[data-translate]')
      trans.map((index, item) => {
        var value = $(item).attr('data-translate');
        if ($(item).attr('placeholder')) {
          $(item).attr('placeholder', gonrinApp().translate(`TRANSLATE:${value}`))
        } else {
          $(item).text(gonrinApp().translate(`TRANSLATE:${value}`))
        }
      })
      this.multi_language_sidebar();
    },
    multi_language_sidebar: function () {
      var trans_title = $('#side-menu').find('[data-translate-title]');
      trans_title.map((index, item) => {
        var value = $(item).attr('data-translate-title');
        $(item).attr("data-original-title", gonrinApp().translate(`TRANSLATE:${value}`));
      })
    },
    showloading: function (content = null) {
      $('#preloader').removeAttr("style");
    },
    hideloading: function () {
      $("#preloader").animate({
        'opacity': '0'
      }, 600, function () {
        setTimeout(function () {
          $("#preloader").css("visibility", "hidden").fadeOut();
        }, 300);
      });
    },
    convert_khongdau: function (strdata) {
      var kituA = ["á", "à", "ạ", "ã", "ả", "â", "ấ", "ầ", "ậ", "ẫ", "ẩ", "ă", "ằ", "ắ", "ẳ", "ẵ", "ặ"],
        kituE = ["é", "è", "ẹ", "ẻ", "ẽ", "ê", "ế", "ề", "ệ", "ễ", "ể", "ệ"],
        kituI = ["í", "ì", "ị", "ỉ", "ĩ"],
        kituO = ["ò", "ó", "ọ", "ỏ", "õ", "ô", "ồ", "ố", "ộ", "ổ", "ỗ", "ơ", "ờ", "ớ", "ợ", "ở", "ỡ"],
        kituU = ["ù", "ú", "ụ", "ủ", "ũ", "ư", "ừ", "ứ", "ự", "ử", "ữ"],
        kituY = ["ỳ", "ý", "ỵ", "ỷ", "ỹ"];
      if (strdata == null || strdata == undefined || strdata == '') {
        return '';
      }
      var str2 = strdata.toLowerCase();
      for (var i = 0; i < kituA.length; i++) {
        str2 = str2.replace(kituA[i], "a");
      }
      for (var i = 0; i < kituE.length; i++) {
        str2 = str2.replace(kituE[i], "e");
      }
      for (var i = 0; i < kituI.length; i++) {
        str2 = str2.replace(kituI[i], "i");
      }
      for (var i = 0; i < kituO.length; i++) {
        str2 = str2.replace(kituO[i], "o");
      }
      for (var i = 0; i < kituU.length; i++) {
        str2 = str2.replace(kituU[i], "u");
      }
      for (var i = 0; i < kituY.length; i++) {
        str2 = str2.replace(kituY[i], "y");
      }
      str2 = str2.replace("đ", "d");
      // if(upper === true){
      // 	return str2.toUpperCase();
      // }
      return str2.trim();
    },
    format_number: function (number) {
      if (number == 0 || number === "0") { return "0"; };
      if (!number) { return ""; };
      number = parseInt(number);
      number = "" + number;
      number = number.replace(",", ".");
      var parts = number.split(".");
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return parts.join(",");
    },
    format_number: function (number, decimals = 2) {
      if (number == 0 || number === "0") { return "0"; };
      if (!number) { return ""; };
      // Ép thành số thực
      number = parseFloat(number.toString().replace(",", "."));
      if (isNaN(number)) { return ""; }
      // Đảm bảo có 2 chữ số sau dấu thập phân
      number = number.toFixed(decimals);
      // Tách phần nguyên và phần thập phân
      var parts = number.split(".");
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");

      return parts.join(",");
    },
    format_number_en: function (number, decimals = 2) {
      if (number == 0 || number === "0") { return "0"; };
      if (!number) { return ""; };
      // Ép thành số thực
      number = parseFloat(number.toString().replace(",", "."));
      if (isNaN(number)) { return ""; }
      // Đảm bảo có 2 chữ số sau dấu thập phân
      number = number.toFixed(decimals);
      // Tách phần nguyên và phần thập phân
      var parts = number.split(".");
      parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");

      return parts.join(".");
    },
    title_case: function (string = '') {
      string = string.toLowerCase().split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
      string = string.toLowerCase().split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join('_');
      return string;
    },
    adpk_startDate_00: function () {
      let start_date = new Date();
      start_date.setHours(0, 0, 0, 0);
      return start_date;
    },
    adpk_startDate_59: function () {
      let start_date = new Date();
      start_date.setHours(23, 59, 59, 999);
      return start_date;
    },
    userHasRole: function (role) {
      return (gonrinApp().currentUser != null && gonrinApp().currentUser.roles != null) && gonrinApp().currentUser.roles.indexOf(role) >= 0;
    },
    addActiveMenu: function (id) {
      var self = this;
      $(".nav-active").removeClass("nav-active")
      $(id).addClass("nav-active")
    },
    // register_button: function (the_el) {
    //   let nav_active_id = Backbone.history.getFragment();
    //   the_el.find("#menu-container").find(`[data-table_type]`).removeClass("nav-active");
    //   the_el.find("#menu-container").find(`[data-table_type="${nav_active_id}"]`).addClass("nav-active");
    // },
    handleError: function (xhr, options = {}) {
      if (xhr && xhr.responseJSON) {
        var error = xhr.responseJSON;
        if (error) {
          this.notify({ message: error.error_message, type: "error" });
        } else {
          this.notify({
            message: "Có lỗi xảy ra, làm mới trang và thử lại!",
            type: "error",
          });
        }
      }
    },
    activeMobileSpace: function (active = "auto", htmlElement = null) {
      if (window.screen.width <= 767) {
        return;
      }
      var pageWrapperEl = $("#page-wrapper");
      if (active == "auto") {
        if (pageWrapperEl.hasClass("minimize")) {
          pageWrapperEl.removeClass("minimize");
          $("#mobile_space_container").fadeOut();
        } else {
          pageWrapperEl.addClass("minimize");
          if (htmlElement) {
            $("#mobile_space_container").empty();
            $(htmlElement).appendTo($("#mobile_space_container"));
          }
          $("#mobile_space_container").fadeIn();
        }
      } else {
        if (active) {
          if (!pageWrapperEl.hasClass("minimize")) {
            pageWrapperEl.addClass("minimize");
          }
          $("#mobile_space_container").empty();
          $(htmlElement).appendTo($("#mobile_space_container"));
          $("#mobile_space_container").fadeIn();
        } else {
          if (pageWrapperEl.hasClass("minimize")) {
            pageWrapperEl.removeClass("minimize");
          }
          $("#mobile_space_container").fadeOut();
        }
      }
    },
    notify: function (options = {}, type = { type: "info" }) {
      $.toast({
        heading: options.title ? options.title : this.translate("Notification"),
        text: options.message ? options.message : "",
        position: options.position ? options.position : "top-right",
        loaderBg: options.loaderBg ? options.loaderBg : "#ff2f00",
        icon: options.type ? options.type : type.type,
        hideAfter: options.hideAfter ? options.hideAfter : 4000,
        stack: options.stack ? options.stack : 6,
      });
    },
  });
});
