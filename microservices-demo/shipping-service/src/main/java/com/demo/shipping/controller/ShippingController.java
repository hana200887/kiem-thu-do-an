package com.demo.shipping.controller;

import com.demo.shipping.dto.CreateShipmentRequest;
import com.demo.shipping.dto.ShipmentResponse;
import com.demo.shipping.service.ShippingDomainService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/shipping")
public class ShippingController {

    private final ShippingDomainService shippingDomainService;

    public ShippingController(ShippingDomainService shippingDomainService) {
        this.shippingDomainService = shippingDomainService;
    }

    @PostMapping("/shipments")
    public ShipmentResponse createShipment(@Valid @RequestBody CreateShipmentRequest request) {
        return shippingDomainService.createShipment(request);
    }
}
