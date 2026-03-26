package com.demo.shipping.service;

import com.demo.shipping.dto.CreateShipmentRequest;
import com.demo.shipping.dto.ShipmentResponse;
import com.demo.shipping.entity.Shipment;
import com.demo.shipping.repository.ShipmentRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ShippingDomainService {

    private final ShipmentRepository shipmentRepository;

    public ShippingDomainService(ShipmentRepository shipmentRepository) {
        this.shipmentRepository = shipmentRepository;
    }

    public ShipmentResponse createShipment(CreateShipmentRequest request) {
        Shipment shipment = new Shipment();
        shipment.setOrderId(request.orderId());
        shipment.setAddress(request.address());
        shipment.setStatus("CREATED");
        shipment.setTrackingNumber("TRK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        shipmentRepository.save(shipment);

        return new ShipmentResponse(true, "CREATED", shipment.getTrackingNumber(), "Shipment created");
    }
}
