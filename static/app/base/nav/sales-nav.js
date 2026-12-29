define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  return [
    {
      title: "Dashboard",
      type: "view",
      collectionName: "call",
      route: "call",
      $ref: "app/sales-screen/home/HomeView",
      icon: "<i class='fas fa-headset'></i>",
      visible: function () {
        return false;
      },
    },
  ];
});
